import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { calculateReadTime, getBlog, getBlogContent } from '../../api/blog-api';
import { apiErrorMessage } from '../../api/project-api';
import { useAuth } from '../../auth/useAuth';
import MahoragaLoader from '../MahoragaLoader';
import RichEditor, { type ImageSupport, type RichEditorHandle } from '../editor/RichEditor';
import {
  deleteDraft, Draft, getDraft, listDrafts, newDraftKey, postDraftKey, PostFields, saveDraft,
} from './drafts';
import { countPhotos, MAX_PHOTOS, pendingId, pendingSrc, publishPost } from './publish';
import './BlogEditor.css';

const AUTOSAVE_MS = 500;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
const EMPTY: PostFields = { title: '', summary: '', tags: '', author: '', body: '' };

const pathFor = (postId: string) => `/blog/${postId.replace(/\.md$/, '')}`;
const draftPath = (d: Draft) =>
  d.key.startsWith('new:') ? `/blog-editor?draft=${d.key.slice(4)}` : `${pathFor(d.key.slice(5))}/edit`;

const sameFields = (a: PostFields, b: PostFields) =>
  (Object.keys(EMPTY) as (keyof PostFields)[]).every(k => a[k].trim() === b[k].trim());

/** Everything the writing page starts from. */
interface Session {
  key: string;
  fields: PostFields;
  images: Map<string, File>;
  post?: { id: string; saved: PostFields };
  /** The server's copy these changes were started from. */
  base?: PostFields;
  /** Unsaved changes from an earlier visit were put back. */
  restored: boolean;
  /** …and the published post has changed since they were made. */
  conflict: boolean;
  /** The post these changes belong to has been deleted. */
  missing: boolean;
}

const loadPost = async (postId: string): Promise<PostFields> => {
  const [meta, body] = await Promise.all([getBlog(postId), getBlogContent(postId)]);
  return { title: meta.title ?? '', summary: meta.summary ?? '', tags: meta.tags ?? '', author: meta.author ?? '', body };
};

const loadSession = async (key: string, routeId: string | undefined, author: string): Promise<Session> => {
  // Writing must still work where storage is blocked; autosave reports the problem.
  const draft = await getDraft(key).catch(() => undefined);
  const postId = routeId ? `${routeId.replace(/\.md$/, '')}.md` : draft?.postId;

  let post: Session['post'];
  let missing = false;
  if (postId) {
    try {
      post = { id: postId, saved: await loadPost(postId) };
    } catch (err) {
      // The post is gone, but the writing isn't: carry on as a new post.
      if (!draft || (err as { response?: { status?: number } }).response?.status !== 404) throw err;
      missing = true;
    }
  }

  const fields = draft
    ? { title: draft.title, summary: draft.summary, tags: draft.tags, author: draft.author, body: draft.body }
    : post?.saved ?? { ...EMPTY, author };
  return {
    key,
    fields,
    post,
    images: new Map(Object.entries(draft?.images ?? {})),
    restored: !!draft && !!post,
    base: draft?.base ?? post?.saved,
    conflict: !!draft?.base && !!post && !sameFields(draft.base, post.saved),
    missing,
  };
};

const formatWhen = (time: number): string =>
  new Date(time).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

const DraftsMenu: React.FC<{ currentKey: string }> = ({ currentKey }) => {
  const [open, setOpen] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const root = useRef<HTMLDivElement>(null);

  const refresh = useCallback(() => { listDrafts().then(setDrafts).catch(() => setDrafts([])); }, []);
  useEffect(refresh, [refresh, open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const others = drafts.filter(d => d.key !== currentKey);

  const remove = async (draft: Draft) => {
    if (!window.confirm(`Delete the draft “${draft.title || 'Untitled'}”? This can’t be undone.`)) return;
    await deleteDraft(draft.key);
    refresh();
  };

  return (
    <div className="drafts" ref={root}>
      <button type="button" className="write-btn" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        Drafts{others.length > 0 && ` (${others.length})`}
      </button>
      {open && (
        <div className="drafts-panel">
          {others.length === 0 && <p className="drafts-note">No other drafts.</p>}
          {others.length > 0 && (
            <ul>
              {others.map(d => (
                <li key={d.key}>
                  <Link to={draftPath(d)} onClick={() => setOpen(false)}>
                    <span>{d.title || 'Untitled'}</span>
                    <small>{d.key.startsWith('post:') ? 'Changes to a published post, ' : ''}{formatWhen(d.updatedAt)}</small>
                  </Link>
                  <button type="button" aria-label={`Delete draft ${d.title || 'Untitled'}`} onClick={() => remove(d)}>×</button>
                </li>
              ))}
            </ul>
          )}
          <Link to="/blog-editor" className="drafts-new" onClick={() => setOpen(false)}>New post</Link>
          <p className="drafts-note">Drafts are kept in this browser only.</p>
        </div>
      )}
    </div>
  );
};

const measure = (body: string, postId?: string) => ({
  // Skips Markdown symbols standing on their own, like - and ##.
  words: body.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length,
  photos: countPhotos(body, postId),
  readTime: calculateReadTime(body.trim()),
});

/** Counting means parsing the whole post, so it waits for a pause rather than slowing every key. */
const WritingStats: React.FC<{ body: string; postId?: string }> = ({ body, postId }) => {
  const [stats, setStats] = useState(() => measure(body, postId));
  const measured = useRef(body);
  useEffect(() => {
    if (measured.current === body) return;
    const timer = window.setTimeout(() => {
      measured.current = body;
      setStats(measure(body, postId));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [body, postId]);

  return (
    <p className="write-count">
      {stats.words} {stats.words === 1 ? 'word' : 'words'}
      {stats.words > 0 && `, ${stats.readTime}`}
      {stats.photos > 0 && (
        <span className={stats.photos > MAX_PHOTOS ? 'is-error' : undefined}>, {stats.photos} of {MAX_PHOTOS} photos</span>
      )}
    </p>
  );
};

type SaveState = 'idle' | 'saving' | 'saved' | 'failed';

const Writer: React.FC<{ session: Session; onDiscard: () => void }> = ({ session, onDiscard }) => {
  const navigate = useNavigate();
  const { getAccessToken } = useAuth();
  const [fields, setFields] = useState(session.fields);
  const [post, setPost] = useState(session.post);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showRestored, setShowRestored] = useState(session.restored);

  const body = useRef<RichEditorHandle>(null);
  const title = useRef<HTMLTextAreaElement>(null);
  const images = useRef(session.images);
  const previews = useRef(new Map<string, string>());

  // What autosave writes. Refs, so leaving the page can save the very latest.
  const latest = useRef({ fields, post });
  latest.current = { fields, post };
  const base = useRef(session.base);
  const written = useRef(session.fields);
  const finished = useRef(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const persist = useCallback((): Promise<void> => {
    const { fields: now, post: current } = latest.current;
    if (finished.current || now === written.current) return queue.current as Promise<void>;
    written.current = now;
    const nothingToKeep = current
      ? sameFields(now, current.saved)
      : !now.title.trim() && !now.summary.trim() && !now.tags.trim() && !now.body.trim();

    // One at a time, so an older save can never land on top of a newer one.
    const next = queue.current.catch(() => undefined).then(async () => {
      if (finished.current) return;
      try {
        if (nothingToKeep) await deleteDraft(session.key);
        else {
          await saveDraft({
            ...now,
            key: session.key,
            postId: current?.id,
            base: current && base.current,
            images: Object.fromEntries([...images.current].filter(([id]) => now.body.includes(pendingSrc(id)))),
            updatedAt: Date.now(),
          });
        }
        if (latest.current.fields === now) setSaveState(nothingToKeep ? 'idle' : 'saved');
      } catch (err) {
        console.error('Could not save the draft:', err);
        written.current = EMPTY;
        setSaveState('failed');
      }
    });
    queue.current = next;
    return next;
  }, [session.key]);

  useEffect(() => {
    if (fields === written.current) return;
    setSaveState(s => (s === 'failed' ? s : 'saving'));
    const timer = window.setTimeout(persist, AUTOSAVE_MS);
    return () => window.clearTimeout(timer);
  }, [fields, persist]);

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') persist(); };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      persist();
    };
  }, [persist]);

  // Only warn when leaving would really lose something.
  const atRisk = busy !== null || saveState === 'saving' || saveState === 'failed';
  useEffect(() => {
    if (!atRisk) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [atRisk]);

  useEffect(() => {
    const urls = previews.current;
    return () => {
      urls.forEach(url => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  useEffect(() => { if (!session.fields.title) title.current?.focus(); }, [session]);

  useLayoutEffect(() => {
    const el = title.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [fields.title]);

  const set = (key: keyof PostFields, value: string) => setFields(prev => ({ ...prev, [key]: value }));

  const imageSupport = useMemo((): ImageSupport => ({
    add: file => {
      if (!PHOTO_TYPES.includes(file.type)) {
        setError(`${file.name} isn't a supported photo. Use JPEG, PNG, WebP, GIF or AVIF.`);
        return null;
      }
      setError(null);
      const id = crypto.randomUUID();
      images.current.set(id, file);
      return pendingSrc(id);
    },
    resolve: src => {
      const id = pendingId(src);
      if (!id) return src;
      const file = images.current.get(id);
      if (!file) return '';
      if (!previews.current.has(id)) previews.current.set(id, URL.createObjectURL(file));
      return previews.current.get(id)!;
    },
  }), []);

  const publish = async () => {
    if (busy) return;
    setError(null);
    setBusy('Publishing…');
    try {
      await persist();
      const token = await getAccessToken();
      if (!token) throw new Error('Your sign-in expired. Sign in again and retry; your draft is safe.');

      const current = latest.current.post;
      if (current) {
        const now = await loadPost(current.id);
        if (!sameFields(now, current.saved)
          && !window.confirm('This post was changed somewhere else since you opened it. Replace that version with yours?')) {
          setBusy(null);
          return;
        }
        latest.current.post = { id: current.id, saved: now };
      }

      const id = await publishPost({
        fields: latest.current.fields,
        images: images.current,
        token,
        existing: latest.current.post,
        onProgress: setBusy,
        onSaved: async (postId, saved) => {
          latest.current.post = { id: postId, saved };
          base.current = saved;
          setPost(latest.current.post);
          // Record it in the draft too, in case the tab closes before the rest finishes.
          written.current = EMPTY;
          await persist();
        },
      });
      finished.current = true;
      await queue.current;
      await deleteDraft(session.key).catch(() => undefined);
      navigate(pathFor(id), { replace: true });
    } catch (err) {
      console.error('Failed to publish:', err);
      const reason = apiErrorMessage(err, 'Something went wrong while publishing');
      setError(!session.post && latest.current.post
        ? `The post is live, but not finished: ${reason.replace(/[.\s]*$/, '.')} Press Update to try again.`
        : reason);
      setBusy(null);
    }
  };

  const discard = async () => {
    if (!window.confirm('Discard your unpublished changes? This can’t be undone.')) return;
    finished.current = true;
    await queue.current;
    await deleteDraft(session.key).catch(() => undefined);
    // A new post that was only partly published carries on as an edit of that post.
    if (session.post && session.key.startsWith('new:')) navigate(`${pathFor(session.post.id)}/edit`, { replace: true });
    else onDiscard();
  };

  const unchanged = !!post && sameFields(fields, post.saved);

  const status = busy ?? {
    idle: '',
    saving: 'Saving…',
    saved: post ? 'Changes saved in this browser, not published' : 'Draft saved in this browser',
    failed: "Couldn't save a draft in this browser. Publish or copy your text before leaving.",
  }[saveState];

  return (
    <div
      className="write"
      onKeyDown={e => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's' && !e.shiftKey) {
          e.preventDefault();
          persist();
        }
      }}
    >
      <div className="write-bar" data-no-push>
        <Link to={session.post ? pathFor(session.post.id) : '/blog'} className="write-back">
          {session.post ? 'View post' : 'Blog'}
        </Link>
        <span className={`write-status${saveState === 'failed' && !busy ? ' is-error' : ''}`} role="status">{status}</span>
        <DraftsMenu currentKey={session.key} />
        <button type="button" className="write-btn write-btn--primary" onClick={publish} disabled={busy !== null || unchanged}>
          {post ? 'Update' : 'Publish'}
        </button>
      </div>

      <div className="write-page">
        {error && <p className="write-notice is-error" role="alert">{error}</p>}
        {session.missing && !post && (
          <p className="write-notice">The published post no longer exists. These are your unpublished changes, and publishing will create a new post.</p>
        )}
        {showRestored && (
          <p className="write-notice">
            <span>
              {session.conflict
                ? 'These are your unpublished changes. The post was updated elsewhere after you started them, and publishing will replace that version.'
                : 'Picked up your unpublished changes from last time.'}
            </span>
            <button type="button" onClick={discard}>Discard them</button>
            <button type="button" onClick={() => setShowRestored(false)}>Keep</button>
          </p>
        )}

        <fieldset disabled={busy !== null}>
          <textarea
            ref={title}
            className="write-title"
            aria-label="Title"
            placeholder="Untitled"
            rows={1}
            maxLength={100}
            value={fields.title}
            onChange={e => set('title', e.target.value.replace(/\n/g, ' '))}
            onKeyDown={e => {
              const atEnd = e.currentTarget.selectionStart === e.currentTarget.value.length;
              if ((e.key === 'Enter' && !e.nativeEvent.isComposing) || (e.key === 'ArrowDown' && atEnd)) {
                e.preventDefault();
                body.current?.focusStart();
              }
            }}
          />

          <div className="write-props">
            <label>
              <span>Summary</span>
              <input value={fields.summary} maxLength={500} placeholder="Shown on the blog page" onChange={e => set('summary', e.target.value)} />
            </label>
            <label>
              <span>Tags</span>
              <input value={fields.tags} maxLength={200} placeholder="react, azure" onChange={e => set('tags', e.target.value)} />
            </label>
            <label>
              <span>Author</span>
              <input value={fields.author} maxLength={50} placeholder="Your name" onChange={e => set('author', e.target.value)} />
            </label>
          </div>
        </fieldset>

        <div inert={busy !== null}>
          <RichEditor
            ref={body}
            label="Post"
            initialMarkdown={session.fields.body}
            onChange={markdown => set('body', markdown)}
            images={imageSupport}
          />
        </div>
      </div>

      <WritingStats body={fields.body} postId={post?.id} />
    </div>
  );
};

/** Loads one draft or post. Remounted by its key when a different one is opened. */
const Loader: React.FC<{ draftKey: string; routeId?: string }> = ({ draftKey, routeId }) => {
  const { currentUser } = useAuth();
  const author = useRef(currentUser?.name ?? '');
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [hasDraft, setHasDraft] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSession(null);
    setError(null);
    loadSession(draftKey, routeId, author.current)
      .then(loaded => { if (!cancelled) setSession(loaded); })
      .catch(async err => {
        const draft = await getDraft(draftKey).catch(() => undefined);
        if (cancelled) return;
        setHasDraft(!!draft);
        setError(apiErrorMessage(err, 'Could not load this post'));
      });
    return () => { cancelled = true; };
  }, [draftKey, routeId, attempt]);

  const copyDraft = async () => {
    const draft = await getDraft(draftKey);
    if (draft) await navigator.clipboard.writeText(`${draft.title}\n\n${draft.body}`);
    setCopied(true);
  };

  const reload = () => setAttempt(n => n + 1);

  if (error) {
    return (
      <div className="page write-load-error">
        <h1>Couldn't open this post</h1>
        <p>{error}</p>
        {hasDraft && <p>Your unpublished changes are still saved in this browser.</p>}
        <button type="button" className="retry-btn" onClick={reload}>Try again</button>
        {hasDraft && <button type="button" className="write-btn" onClick={copyDraft}>{copied ? 'Copied' : 'Copy my text'}</button>}
      </div>
    );
  }
  if (!session) return <div className="page"><MahoragaLoader label="Opening…" /></div>;
  return <Writer key={attempt} session={session} onDiscard={reload} />;
};

const BlogEditor: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const draft = params.get('draft');

  if (id) {
    const key = postDraftKey(`${id.replace(/\.md$/, '')}.md`);
    return <Loader key={key} draftKey={key} routeId={id} />;
  }
  // Every new post gets its own address, so reloading comes back to it.
  if (!draft) return <Navigate to={`/blog-editor?draft=${crypto.randomUUID()}`} replace />;
  return <Loader key={draft} draftKey={newDraftKey(draft)} />;
};

export default BlogEditor;
