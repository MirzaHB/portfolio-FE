import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  addProjectPhoto,
  apiErrorMessage,
  createProject,
  deleteProject,
  deleteProjectPhoto,
  getProject,
  Project,
  ProjectInput,
  ProjectPhoto,
  updateProject,
} from '../../api/project-api';
import { BlogPost, getBlogs, sortBlogsByDate } from '../../api/blog-api';
import { useAuth } from '../../auth/useAuth';
import { prepareImage } from '../../utils/prepareImage';
import MahoragaLoader from '../MahoragaLoader';
import Markdown from '../common/Markdown';
import './ProjectEditor.css';

interface FormState {
  title: string;
  summary: string;
  body: string;
  tech: string;
  timeframe: string;
  repoUrl: string;
  liveUrl: string;
  blogId: string;
  featured: boolean;
  published: boolean;
  sortOrder: number;
}

/** A photo picked on a project that doesn't exist yet; uploaded after the first save. */
interface QueuedPhoto {
  key: string;
  file: File;
  preview: string;
  caption: string;
}

const EMPTY_FORM: FormState = {
  title: '',
  summary: '',
  body: '',
  tech: '',
  timeframe: '',
  repoUrl: '',
  liveUrl: '',
  blogId: '',
  featured: false,
  published: false,
  sortOrder: 0,
};

const formFrom = (p: Project): FormState => ({
  title: p.title,
  summary: p.summary ?? '',
  body: p.body ?? '',
  tech: p.tech.join(', '),
  timeframe: p.timeframe ?? '',
  repoUrl: p.repoUrl ?? '',
  liveUrl: p.liveUrl ?? '',
  blogId: p.blogId ?? '',
  featured: p.featured,
  published: p.published,
  sortOrder: p.sortOrder,
});

const toInput = (form: FormState, photos: ProjectPhoto[]): ProjectInput => ({
  title: form.title.trim(),
  summary: form.summary.trim() || undefined,
  body: form.body.trim() ? form.body : undefined,
  tech: form.tech.split(',').map(t => t.trim()).filter(Boolean),
  timeframe: form.timeframe.trim() || undefined,
  repoUrl: form.repoUrl.trim() || undefined,
  liveUrl: form.liveUrl.trim() || undefined,
  blogId: form.blogId || undefined,
  featured: form.featured,
  published: form.published,
  sortOrder: Number.isFinite(form.sortOrder) ? form.sortOrder : 0,
  photos: photos.map(p => ({ id: p.id, caption: p.caption?.trim() || undefined })),
});

const ProjectEditor: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isNew = !id;
  const navigate = useNavigate();
  const location = useLocation();
  const { getAccessToken } = useAuth();

  const [loading, setLoading] = useState(!isNew);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [photos, setPhotos] = useState<ProjectPhoto[]>([]);
  const [queued, setQueued] = useState<QueuedPhoto[]>([]);
  const [savedSnapshot, setSavedSnapshot] = useState(() => JSON.stringify(toInput(EMPTY_FORM, [])));
  const [blogs, setBlogs] = useState<BlogPost[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  // A message can arrive from the create step, which navigates here afterwards.
  const [message, setMessage] = useState<{ kind: 'error' | 'ok'; text: string } | null>(
    () => (location.state as { message?: { kind: 'error' | 'ok'; text: string } } | null)?.message ?? null
  );
  const [showPreview, setShowPreview] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Read through a ref so a new getAccessToken identity never re-runs the
  // load effect (which would throw away unsaved edits).
  const getAccessTokenRef = useRef(getAccessToken);
  getAccessTokenRef.current = getAccessToken;
  const token = useCallback(async () => {
    const t = await getAccessTokenRef.current();
    if (!t) throw new Error('Your sign-in expired. Sign in again and retry.');
    return t;
  }, []);

  // Load the project being edited, and the blog posts for the "related post" picker.
  useEffect(() => {
    getBlogs().then(list => setBlogs(sortBlogsByDate(list))).catch(() => setBlogs([]));
  }, []);

  useEffect(() => {
    if (isNew) return;
    let cancelled = false;
    (async () => {
      try {
        const project = await getProject(id!, await token());
        if (cancelled) return;
        setForm(formFrom(project));
        setPhotos(project.photos);
        setSavedSnapshot(JSON.stringify(toInput(formFrom(project), project.photos)));
      } catch (err) {
        if (!cancelled) setLoadError(apiErrorMessage(err, 'Could not load this project'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id, isNew, token]);

  const dirty = useMemo(
    () => queued.length > 0 || JSON.stringify(toInput(form, photos)) !== savedSnapshot,
    [form, photos, queued, savedSnapshot]
  );

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  // Free preview URLs for queued photos when leaving the page.
  const queuedRef = useRef(queued);
  queuedRef.current = queued;
  useEffect(() => () => queuedRef.current.forEach(q => URL.revokeObjectURL(q.preview)), []);

  const unqueue = (key: string) => {
    setQueued(prev => {
      const gone = prev.find(p => p.key === key);
      if (gone) URL.revokeObjectURL(gone.preview);
      return prev.filter(p => p.key !== key);
    });
  };

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm(prev => ({ ...prev, [key]: value }));

  const uploadFiles = async (projectId: string, items: { file: File; caption?: string }[]) => {
    const t = await token();
    const added: ProjectPhoto[] = [];
    for (let i = 0; i < items.length; i++) {
      setBusy(`Uploading photo ${i + 1} of ${items.length}…`);
      const prepared = await prepareImage(items[i].file);
      added.push(await addProjectPhoto(projectId, { ...prepared, caption: items[i].caption }, t));
    }
    return added;
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    if (fileInput.current) fileInput.current.value = '';
    setMessage(null);

    if (isNew) {
      setQueued(prev => [
        ...prev,
        ...list.map(file => ({
          key: `${file.name}-${file.size}-${Math.random()}`,
          file,
          preview: URL.createObjectURL(file),
          caption: '',
        })),
      ]);
      return;
    }

    try {
      const added = await uploadFiles(id!, list.map(file => ({ file })));
      setPhotos(prev => [...prev, ...added]);
      // Uploads are saved right away, so they're part of the saved state.
      setSavedSnapshot(prev => {
        const saved = JSON.parse(prev) as ProjectInput;
        saved.photos = [...(saved.photos ?? []), ...added.map(p => ({ id: p.id, caption: undefined }))];
        return JSON.stringify(saved);
      });
      setMessage({ kind: 'ok', text: `Added ${added.length} ${added.length === 1 ? 'photo' : 'photos'}.` });
    } catch (err) {
      setMessage({ kind: 'error', text: apiErrorMessage(err, 'A photo failed to upload') });
    } finally {
      setBusy(null);
    }
  };

  const movePhoto = (index: number, to: number) => {
    setPhotos(prev => {
      if (to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(to, 0, item);
      return next;
    });
  };

  const removePhoto = async (photo: ProjectPhoto) => {
    if (!window.confirm('Delete this photo? This can’t be undone.')) return;
    setBusy('Deleting photo…');
    setMessage(null);
    try {
      await deleteProjectPhoto(id!, photo.id, await token());
      setPhotos(prev => prev.filter(p => p.id !== photo.id));
      setSavedSnapshot(prev => {
        const saved = JSON.parse(prev) as ProjectInput;
        saved.photos = (saved.photos ?? []).filter(p => p.id !== photo.id);
        return JSON.stringify(saved);
      });
    } catch (err) {
      setMessage({ kind: 'error', text: apiErrorMessage(err, 'Could not delete the photo') });
    } finally {
      setBusy(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setMessage({ kind: 'error', text: 'Give the project a title.' });
      return;
    }

    setMessage(null);
    setBusy('Saving…');
    try {
      const t = await token();
      if (isNew) {
        const created = await createProject(toInput(form, []), t);

        // The project exists from here on, so always move to its edit page,
        // even if a photo fails, rather than letting "Create" run twice.
        let next: { kind: 'error' | 'ok'; text: string } = { kind: 'ok', text: 'Project created.' };
        try {
          if (queued.length > 0) {
            await uploadFiles(created.id, queued.map(q => ({ file: q.file, caption: q.caption.trim() || undefined })));
          }
        } catch (err) {
          next = {
            kind: 'error',
            text: `Project created, but a photo failed to upload: ${apiErrorMessage(err, 'unknown error')}. Add it again below.`,
          };
        }
        queued.forEach(q => URL.revokeObjectURL(q.preview));
        setQueued([]);
        setSavedSnapshot(JSON.stringify(toInput(form, [])));
        navigate(`/projects/${created.id}/edit`, { replace: true, state: { message: next } });
        return;
      }

      const updated = await updateProject(id!, toInput(form, photos), t);
      setForm(formFrom(updated));
      setPhotos(updated.photos);
      setSavedSnapshot(JSON.stringify(toInput(formFrom(updated), updated.photos)));
      setMessage({ kind: 'ok', text: 'Saved.' });
    } catch (err) {
      setMessage({ kind: 'error', text: apiErrorMessage(err, 'Could not save the project') });
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete “${form.title}” and all its photos? This can’t be undone.`)) return;
    setBusy('Deleting project…');
    try {
      await deleteProject(id!, await token());
      setSavedSnapshot(JSON.stringify(toInput(form, photos)));
      navigate('/projects', { replace: true });
    } catch (err) {
      setMessage({ kind: 'error', text: apiErrorMessage(err, 'Could not delete the project') });
      setBusy(null);
    }
  };

  if (loading) {
    return <div className="page"><MahoragaLoader label="Loading project…" /></div>;
  }

  if (loadError) {
    return (
      <div className="page editor-load-error">
        <h1>Couldn't open this project</h1>
        <p>{loadError}</p>
        <Link to="/projects" className="retry-btn">Back to projects</Link>
      </div>
    );
  }

  const disabled = busy !== null;

  return (
    <div className="page project-editor">
      <div className="editor-top">
        <Link to={isNew ? '/projects' : `/projects/${id}`} className="project-back">
          {isNew ? 'All projects' : 'View project'}
        </Link>
      </div>

      <h1 className="editor-title">{isNew ? 'New project' : `Edit ${form.title || 'project'}`}</h1>

      <form className="editor-form" onSubmit={handleSave}>
        <section className="editor-section">
          <h2>Basics</h2>

          <label className="field">
            <span>Title</span>
            <input value={form.title} onChange={e => set('title', e.target.value)} maxLength={120} required />
            {isNew && <small>Also used for the web address, which can't be changed later.</small>}
            {!isNew && <small>Web address: /projects/{id}</small>}
          </label>

          <label className="field">
            <span>Summary</span>
            <textarea value={form.summary} onChange={e => set('summary', e.target.value)} rows={3} maxLength={600} />
            <small>One or two sentences. Shown on the projects page and home page.</small>
          </label>

          <div className="field-row">
            <label className="field">
              <span>When</span>
              <input value={form.timeframe} onChange={e => set('timeframe', e.target.value)} maxLength={60}
                placeholder="2025, or In progress" />
            </label>
            <label className="field">
              <span>Built with</span>
              <input value={form.tech} onChange={e => set('tech', e.target.value)} placeholder="C#, React, Azure" />
              <small>Separate with commas.</small>
            </label>
          </div>
        </section>

        <section className="editor-section">
          <h2>Links</h2>
          <div className="field-row">
            <label className="field">
              <span>Live site</span>
              <input type="url" value={form.liveUrl} onChange={e => set('liveUrl', e.target.value)} placeholder="https://" />
            </label>
            <label className="field">
              <span>Code</span>
              <input type="url" value={form.repoUrl} onChange={e => set('repoUrl', e.target.value)} placeholder="https://github.com/…" />
            </label>
          </div>
          <label className="field">
            <span>Related blog post</span>
            <select value={form.blogId} onChange={e => set('blogId', e.target.value)}>
              <option value="">None</option>
              {blogs.map(b => (
                <option key={b.id} value={b.id}>{b.title || 'Untitled post'}</option>
              ))}
              {form.blogId && !blogs.some(b => b.id === form.blogId) && (
                <option value={form.blogId}>{form.blogId}</option>
              )}
            </select>
          </label>
        </section>

        <section className="editor-section">
          <h2>Photos</h2>
          <p className="section-hint">
            The first photo is the cover. Large photos are shrunk before uploading.
            {!isNew && ' New photos are saved straight away; captions and order save with the rest of the form.'}
          </p>

          {photos.length > 0 && (
            <ol className="photo-list">
              {photos.map((photo, i) => (
                <li key={photo.id} className="photo-row">
                  <img src={photo.url} alt="" className="photo-row-thumb" />
                  <div className="photo-row-body">
                    <input
                      aria-label={`Caption for photo ${i + 1}`}
                      placeholder="Caption (optional)"
                      value={photo.caption ?? ''}
                      maxLength={300}
                      onChange={e => setPhotos(prev => prev.map(p => p.id === photo.id ? { ...p, caption: e.target.value } : p))}
                    />
                    <div className="photo-row-actions">
                      {i === 0 ? <span className="cover-label">Cover</span> : (
                        <button type="button" onClick={() => movePhoto(i, 0)} disabled={disabled}>Make cover</button>
                      )}
                      <button type="button" onClick={() => movePhoto(i, i - 1)} disabled={disabled || i === 0}
                        aria-label={`Move photo ${i + 1} up`}>↑</button>
                      <button type="button" onClick={() => movePhoto(i, i + 1)} disabled={disabled || i === photos.length - 1}
                        aria-label={`Move photo ${i + 1} down`}>↓</button>
                      <button type="button" className="danger" onClick={() => removePhoto(photo)} disabled={disabled}>Delete</button>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}

          {queued.length > 0 && (
            <ol className="photo-list">
              {queued.map((q, i) => (
                <li key={q.key} className="photo-row">
                  <img src={q.preview} alt="" className="photo-row-thumb" />
                  <div className="photo-row-body">
                    <input
                      aria-label={`Caption for new photo ${i + 1}`}
                      placeholder="Caption (optional)"
                      value={q.caption}
                      maxLength={300}
                      onChange={e => setQueued(prev => prev.map(p => p.key === q.key ? { ...p, caption: e.target.value } : p))}
                    />
                    <div className="photo-row-actions">
                      {i === 0 && <span className="cover-label">Cover</span>}
                      <span className="queued-label">Uploads when you create the project</span>
                      <button type="button" className="danger" onClick={() => unqueue(q.key)}>
                        Remove
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}

          <label className={`photo-drop${disabled ? ' is-disabled' : ''}`}>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
              multiple
              disabled={disabled}
              onChange={e => handleFiles(e.target.files)}
            />
            <span>Add photos</span>
            <small>JPEG, PNG, WebP, GIF or AVIF, up to 15MB each</small>
          </label>
        </section>

        <section className="editor-section">
          <div className="section-heading-row">
            <h2>Write-up</h2>
            <button type="button" className="link-btn" onClick={() => setShowPreview(p => !p)}>
              {showPreview ? 'Edit' : 'Preview'}
            </button>
          </div>
          {showPreview ? (
            <div className="writeup-preview markdown-body">
              {form.body.trim() ? <Markdown>{form.body}</Markdown> : <p className="section-hint">Nothing written yet.</p>}
            </div>
          ) : (
            <label className="field">
              <span className="visually-hidden">Write-up</span>
              <textarea
                className="writeup-input"
                value={form.body}
                onChange={e => set('body', e.target.value)}
                rows={16}
                placeholder="What it is, why you built it, how it works, what you'd do differently… Markdown works here."
              />
            </label>
          )}
        </section>

        <section className="editor-section">
          <h2>Visibility</h2>
          <label className="check">
            <input type="checkbox" checked={form.published} onChange={e => set('published', e.target.checked)} />
            <span>
              Published
              <small>Drafts are only visible to you.</small>
            </span>
          </label>
          <label className="check">
            <input type="checkbox" checked={form.featured} onChange={e => set('featured', e.target.checked)} />
            <span>
              Show on the home page
              <small>The first three featured projects appear there.</small>
            </span>
          </label>
          <label className="field field--narrow">
            <span>Position</span>
            <input type="number" value={form.sortOrder} onChange={e => set('sortOrder', parseInt(e.target.value, 10) || 0)} />
            <small>Lower numbers come first.</small>
          </label>
        </section>

        <div className="editor-actions">
          <button type="submit" className="retry-btn" disabled={disabled}>
            {isNew ? 'Create project' : 'Save changes'}
          </button>
          {busy && <span className="editor-status" role="status">{busy}</span>}
          {!busy && message && (
            <span className={`editor-status ${message.kind === 'error' ? 'is-error' : ''}`} role={message.kind === 'error' ? 'alert' : 'status'}>
              {message.text}
            </span>
          )}
          {!busy && !message && dirty && <span className="editor-status">Unsaved changes</span>}
        </div>

        {!isNew && (
          <section className="editor-section danger-zone">
            <h2>Delete project</h2>
            <p className="section-hint">Removes the project and all of its photos.</p>
            <button type="button" className="danger-btn" onClick={handleDelete} disabled={disabled}>
              Delete this project
            </button>
          </section>
        )}
      </form>
    </div>
  );
};

export default ProjectEditor;
