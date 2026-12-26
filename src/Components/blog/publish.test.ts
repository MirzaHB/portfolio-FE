import { beforeEach, expect, test, vi } from 'vitest';
import * as api from '../../api/blog-api';
import { countPhotos, publishPost, toPlainText, type PublishRequest } from './publish';

vi.mock('../../utils/prepareImage', () => ({
  prepareImage: async (file: File) => ({ file, width: 1, height: 1 }),
}));
vi.mock('../../api/blog-api');

const ID = 'guid.md';
const url = (n: number) => `https://cdn/blogphotos/guid_${n}.webp`;
const photo = (name: string) => new File(['x'], name, { type: 'image/webp' });
const empty = { title: 'T', summary: '', tags: '', author: '', body: '' };
let slots: Set<number>;

const request = (over: Partial<PublishRequest>): PublishRequest => ({
  fields: empty, images: new Map(), token: 'token', onSaved: vi.fn(), onProgress: vi.fn(), ...over,
});

beforeEach(() => {
  slots = new Set();
  vi.mocked(api.createBlog).mockResolvedValue({ id: ID, message: '' });
  vi.mocked(api.updateBlog).mockResolvedValue({ message: '' });
  vi.mocked(api.updateBlogContent).mockResolvedValue({ message: '' });
  vi.mocked(api.uploadBlogPhoto).mockImplementation(async (_id, n) => { slots.add(n); return { message: '' }; });
  vi.mocked(api.getBlog).mockImplementation(async () => ({
    id: ID, url: '', blobName: ID, photoUrls: [...slots].sort().map(url),
  }));
});

test('a text post is created once, without repeating the title in the body', async () => {
  await publishPost(request({ fields: { ...empty, body: 'Hello' } }));
  expect(await vi.mocked(api.createBlog).mock.calls[0][0].file.text()).toBe('Hello');
  expect(api.updateBlogContent).not.toHaveBeenCalled();
  expect(api.updateBlog).not.toHaveBeenCalled();
});

test('photos are uploaded after the post exists, then put in the text', async () => {
  const onSaved = vi.fn();
  await publishPost(request({
    fields: { ...empty, body: 'Hi\n\n![one](draft-image:a)\n\n![two](draft-image:b)' },
    images: new Map([['a', photo('a.webp')], ['b', photo('b.webp')]]),
    onSaved,
  }));
  expect(await vi.mocked(api.createBlog).mock.calls[0][0].file.text()).toBe('Hi');
  expect(onSaved).toHaveBeenCalledWith(ID, expect.objectContaining({ body: 'Hi' }));
  const body = vi.mocked(api.updateBlogContent).mock.calls[0][1];
  expect(body).toMatch(/!\[one\]\(https:\/\/cdn\/blogphotos\/guid_1\.webp\?v=\w+\)/);
  expect(body).toMatch(/!\[two\]\(https:\/\/cdn\/blogphotos\/guid_2\.webp\?v=\w+\)/);
});

test('a new photo never overwrites one the post still shows', async () => {
  slots = new Set([1, 2]);
  const saved = { ...empty, body: `![](${url(1)})` };
  const add = (body: string) => publishPost(request({
    fields: { ...saved, body: `${body}\n\n![](draft-image:a)` },
    images: new Map([['a', photo('a.webp')]]),
    existing: { id: ID, saved },
  }));

  await add(saved.body);
  expect(vi.mocked(api.uploadBlogPhoto).mock.calls[0][1]).toBe(3); // the empty slot

  slots = new Set([1, 2, 3]);
  await add(saved.body);
  expect(vi.mocked(api.uploadBlogPhoto).mock.calls[1][1]).toBe(2); // full, so one nobody sees
});

test('too many photos is caught before anything is created', async () => {
  const ids = ['a', 'b', 'c', 'd'];
  const body = ids.map(i => `![](draft-image:${i})`).join('\n\n');
  expect(countPhotos(`${body}\n\n![](https://elsewhere/x.png)`)).toBe(4);
  await expect(publishPost(request({
    fields: { ...empty, body }, images: new Map(ids.map(i => [i, photo(i)])),
  }))).rejects.toThrow(/up to 3/);
  expect(api.createBlog).not.toHaveBeenCalled();
});

test('square brackets in a photo description do not hide it from the photo limit', async () => {
  const saved = { ...empty, body: [1, 2, 3].map(n => `![Fig [${n}]](${url(n)})`).join('\n\n') };
  expect(countPhotos(saved.body, ID)).toBe(3);
  await expect(publishPost(request({
    fields: { ...saved, body: `${saved.body}\n\n![a\\]](draft-image:a)` },
    images: new Map([['a', photo('a.webp')]]),
    existing: { id: ID, saved },
  }))).rejects.toThrow(/up to 3/);
  expect(api.uploadBlogPhoto).not.toHaveBeenCalled();
});

test('a post whose confirmation was lost is found, not published twice', async () => {
  vi.mocked(api.createBlog).mockRejectedValue(new Error('timeout'));
  vi.mocked(api.getBlogs).mockResolvedValue([
    { id: 'old.md', title: 'T', url: '', blobName: '', createdDate: '2020-01-01T00:00:00Z' },
    { id: ID, title: 'T', url: '', blobName: '', createdDate: new Date().toISOString() },
  ]);
  vi.mocked(api.getBlogContent).mockResolvedValue('Hello');
  expect(await publishPost(request({ fields: { ...empty, body: 'Hello' } }))).toBe(ID);

  vi.mocked(api.getBlogs).mockResolvedValue([]);
  await expect(publishPost(request({ fields: { ...empty, body: 'Hello' } }))).rejects.toThrow('timeout');
});

test('only what changed is sent, and clearing a field is refused rather than ignored', async () => {
  const saved = { ...empty, summary: 'old', body: 'Same' };
  await publishPost(request({ fields: { ...saved, title: 'New' }, existing: { id: ID, saved } }));
  expect(api.updateBlog).toHaveBeenCalledTimes(1);
  expect(api.updateBlogContent).not.toHaveBeenCalled();

  await expect(publishPost(request({ fields: { ...saved, summary: '' }, existing: { id: ID, saved } })))
    .rejects.toThrow(/can't clear the summary/);
});

test('typographic characters become plain ones, and others are named', () => {
  expect(toPlainText('Title', 'Don’t “stop”… now — ok')).toBe('Don\'t "stop"... now - ok');
  expect(() => toPlainText('The title', 'Café 🎉')).toThrow(/é 🎉/);
});
