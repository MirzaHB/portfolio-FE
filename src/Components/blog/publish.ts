import {
  BlogPost, createBlog, CreateBlogRequest, getBlog, getBlogContent, getBlogs, updateBlog, updateBlogContent, uploadBlogPhoto,
} from '../../api/blog-api';
import { imageUrls, mapImages } from '../editor/markdown';
import { prepareImage } from '../../utils/prepareImage';
import type { PostFields } from './drafts';

/** The API keeps three numbered photos per post. */
export const MAX_PHOTOS = 3;
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

const PENDING = 'draft-image:';
export const pendingSrc = (id: string) => `${PENDING}${id}`;
export const pendingId = (src: string) => (src.startsWith(PENDING) ? src.slice(PENDING.length) : null);

const pendingIds = (body: string): string[] =>
  [...new Set(imageUrls(body).map(pendingId).filter(id => id !== null))];

const slotIn = (url: string, postId: string): number | null => {
  const name = `${postId.replace(/\.[^.]+$/, '')}_`;
  const at = url.indexOf(name);
  const slot = at < 0 ? NaN : parseInt(url.slice(at + name.length), 10);
  return slot >= 1 && slot <= MAX_PHOTOS ? slot : null;
};

/** Which of the post's photo slots this text shows. */
const slotsUsed = (body: string, postId?: string): Set<number> => {
  const used = new Set<number>();
  if (!postId) return used;
  for (const url of imageUrls(body)) {
    const slot = slotIn(url, postId);
    if (slot) used.add(slot);
  }
  return used;
};

/** How many of the post's photo slots this text needs. Photos hosted elsewhere don't count. */
export const countPhotos = (body: string, postId?: string): number =>
  slotsUsed(body, postId).size + pendingIds(body).length;

/**
 * Titles, summaries, authors and tags are stored as HTTP headers, which only
 * carry plain ASCII. Swap the typographic characters keyboards insert for their
 * plain equivalents, and name anything else instead of letting the save fail.
 */
export const toPlainText = (label: string, value: string): string => {
  const text = value
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/[\u2010-\u2012\u2212]/g, '-')
    .replace(/\s*[\u2013\u2014]\s*/g, ' - ')
    .replace(/\u2026/g, '...')
    .replace(/\s+/g, ' ')
    .trim();
  const bad = [...new Set(text.match(/[^\x20-\x7e]/gu) ?? [])];
  if (bad.length > 0) {
    throw new Error(`${label} can't include ${bad.join(' ')} yet: the server only accepts plain characters there. They're fine in the post itself.`);
  }
  return text;
};

export interface PublishRequest {
  fields: PostFields;
  images: ReadonlyMap<string, File>;
  token: string;
  /** Present when the post already exists. */
  existing?: { id: string; saved: PostFields };
  /**
   * Called whenever the server's copy changes: as soon as a new post exists, so a
   * retry updates it instead of creating another, and after its text is replaced.
   */
  onSaved: (id: string, saved: PostFields) => void | Promise<void>;
  onProgress: (text: string) => void;
}

const uploadPending = async (
  body: string, ids: string[], postId: string, liveBody: string, req: PublishRequest
): Promise<string> => {
  const post: BlogPost = await getBlog(postId);
  const filled = new Set((post.photoUrls ?? []).map(url => slotIn(url, postId)));
  const wanted = slotsUsed(body, postId);
  const live = slotsUsed(liveBody, postId);

  // Empty slots first, then photos nobody can see, and only then one this very
  // edit removes, since readers see that slot until the new text is saved.
  const cost = (slot: number) => (live.has(slot) ? 2 : filled.has(slot) ? 1 : 0);
  const free = [1, 2, 3].filter(slot => !wanted.has(slot)).sort((a, b) => cost(a) - cost(b));

  const slots = new Map<string, number>();
  for (const [i, id] of ids.entries()) {
    req.onProgress(ids.length > 1 ? `Uploading photo ${i + 1} of ${ids.length}…` : 'Uploading photo…');
    const { file } = await prepareImage(req.images.get(id)!);
    if (file.size > MAX_PHOTO_BYTES) throw new Error(`${file.name} is over 10MB. Use a smaller version.`);
    await uploadBlogPhoto(postId, free[i], file, req.token);
    slots.set(id, free[i]);
  }

  const urls = (await getBlog(postId)).photoUrls ?? [];
  // Photos keep the same address when replaced and are cached for hours, so
  // mark each upload to stop readers seeing the previous one.
  const version = Date.now().toString(36);
  return mapImages(body, src => {
    const id = pendingId(src);
    if (!id) return src;
    const url = urls.find(u => slotIn(u, postId) === slots.get(id));
    if (!url) throw new Error("A photo uploaded, but the server didn't list it. Try again.");
    return `${url}?v=${version}`;
  });
};

/**
 * Creates a post. If the connection drops first, the post may exist anyway, so
 * look for it rather than let a retry publish the same thing twice.
 */
const createOnce = async (data: CreateBlogRequest & { title: string }, text: string, token: string): Promise<string> => {
  const started = Date.now();
  try {
    return (await createBlog(data, token)).id;
  } catch (err) {
    if ((err as { response?: unknown }).response) throw err;
    // Allow for the server's clock being a little behind.
    const recent = (await getBlogs().catch(() => [])).filter(p =>
      p.title === data.title && p.createdDate && new Date(p.createdDate).getTime() > started - 120_000);
    for (const post of recent) {
      if ((await getBlogContent(post.id).catch(() => null)) === text) return post.id;
    }
    throw err;
  }
};

/** Creates or updates a post. Returns its id. */
export const publishPost = async (req: PublishRequest): Promise<string> => {
  const { token, images, onProgress } = req;
  const meta = {
    title: toPlainText('The title', req.fields.title),
    summary: toPlainText('The summary', req.fields.summary),
    tags: toPlainText('Tags', req.fields.tags),
    author: toPlainText('The author', req.fields.author),
  };
  const body = req.fields.body.trim();

  if (!meta.title) throw new Error('Add a title before publishing.');
  if (!body) throw new Error('Write something before publishing.');

  const pending = pendingIds(body);
  if (pending.some(id => !images.has(id))) {
    throw new Error('A photo is missing from this draft. Remove it and add it again.');
  }
  if (countPhotos(body, req.existing?.id) > MAX_PHOTOS) {
    throw new Error(`A post can have up to ${MAX_PHOTOS} uploaded photos. Remove one to publish.`);
  }

  let existing = req.existing;

  if (existing) {
    // The API ignores empty values, so clearing one would silently do nothing.
    const { saved } = existing;
    const cleared = (['summary', 'tags', 'author'] as const).filter(k => saved[k].trim() && !meta[k]);
    if (cleared.length > 0) {
      throw new Error(`The server can't clear the ${cleared.join(' or ')} once it's set. Change it instead of leaving it empty.`);
    }
  } else {
    onProgress('Publishing…');
    // Photos need the post's id, so they follow once it exists.
    const text = (pending.length > 0 ? mapImages(body, src => (pendingId(src) ? null : src)) : body) || meta.title;
    const file = new File([text], 'post.md', { type: 'text/markdown' });
    const id = await createOnce({ file, ...meta }, text, token);
    existing = { id, saved: { ...meta, body: text } };
    await req.onSaved(id, existing.saved);
  }

  const { id, saved } = existing;
  const finalBody = pending.length > 0 ? await uploadPending(body, pending, id, saved.body, req) : body;

  onProgress('Publishing…');
  if (finalBody !== saved.body.trim()) {
    await updateBlogContent(id, finalBody, token);
    await req.onSaved(id, { ...saved, body: finalBody });
  }
  if (meta.title !== saved.title || meta.summary !== saved.summary || meta.tags !== saved.tags || meta.author !== saved.author) {
    await updateBlog(id, meta, token);
  }
  return id;
};
