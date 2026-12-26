import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, test, vi } from 'vitest';
import * as api from '../../api/blog-api';
import BlogEditor from './BlogEditor';
import type { Draft } from './drafts';

const store = vi.hoisted(() => new Map<string, any>());
vi.mock('./drafts', async importOriginal => ({
  ...await importOriginal<typeof import('./drafts')>(),
  getDraft: async (key: string) => store.get(key),
  saveDraft: async (draft: Draft) => { store.set(draft.key, draft); },
  deleteDraft: async (key: string) => { store.delete(key); },
  listDrafts: async () => [...store.values()],
}));
vi.mock('../../auth/useAuth', () => ({
  useAuth: () => ({ currentUser: { name: 'Me' }, getAccessToken: async () => 'token' }),
}));
vi.mock('../../api/blog-api', async importOriginal => ({
  ...await importOriginal<typeof import('../../api/blog-api')>(),
  getBlog: vi.fn(), getBlogs: vi.fn(), getBlogContent: vi.fn(), createBlog: vi.fn(), updateBlog: vi.fn(), updateBlogContent: vi.fn(),
}));

const base = { title: 'Post', summary: '', tags: '', author: 'Me', body: 'Hi *there*\n\n* item' };
let server = { ...base };

beforeEach(() => {
  store.clear();
  server = { ...base };
  vi.mocked(api.getBlog).mockImplementation(async id => ({ id, url: '', blobName: id, ...server }));
  vi.mocked(api.getBlogContent).mockImplementation(async () => server.body);
  vi.mocked(api.updateBlog).mockResolvedValue({ message: '' });
  vi.mocked(api.createBlog).mockResolvedValue({ id: 'new.md', message: '' });
});

const open = (url: string) => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route path="/blog-editor" element={<BlogEditor />} />
      <Route path="/blog/:id/edit" element={<BlogEditor />} />
      <Route path="/blog/:id" element={<p>published page</p>} />
    </Routes>
  </MemoryRouter>
);
const settle = () => act(() => new Promise(r => setTimeout(r, 700)));

test('a new post is autosaved, and an empty one is not published', async () => {
  const user = userEvent.setup();
  open('/blog-editor?draft=a');
  await user.type(await screen.findByLabelText('Title'), 'Hello');
  await screen.findByText('Draft saved in this browser');
  expect(store.get('new:a')).toMatchObject({ title: 'Hello', author: 'Me' });

  await user.click(screen.getByRole('button', { name: 'Publish' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/write something/i);
  expect(api.createBlog).not.toHaveBeenCalled();
});

test('Enter in the title moves to the body at once, so fast typing is not left behind', async () => {
  open('/blog-editor?draft=a');
  const title = await screen.findByLabelText('Title');
  title.focus();
  fireEvent.keyDown(title, { key: 'Enter' });
  expect(screen.getByRole('textbox', { name: 'Post' })).toHaveFocus();
});

test('opening a post and clicking in it is not an edit', async () => {
  open('/blog/p/edit');
  fireEvent.focus(await screen.findByRole('textbox', { name: 'Post' }));
  await settle();
  expect(store.size).toBe(0);
  expect(screen.getByRole('button', { name: 'Update' })).toBeDisabled();
});

test('the warning about changes made elsewhere survives further edits', async () => {
  const user = userEvent.setup();
  store.set('post:p.md', { ...base, key: 'post:p.md', postId: 'p.md', title: 'Mine', base, images: {}, updatedAt: 1 });
  server.body = 'Changed elsewhere';

  const { unmount } = open('/blog/p/edit');
  expect(await screen.findByText(/updated elsewhere/)).toBeInTheDocument();
  await user.type(screen.getByLabelText('Title'), '!');
  await settle();
  unmount();

  open('/blog/p/edit');
  expect(await screen.findByText(/updated elsewhere/)).toBeInTheDocument();
  expect(screen.getByLabelText('Title')).toHaveValue('Mine!');
});

test('a post changed while it was open is only replaced after asking', async () => {
  const user = userEvent.setup();
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  open('/blog/p/edit');
  await user.type(await screen.findByLabelText('Title'), '!');
  server.summary = 'Added in another tab';

  await user.click(screen.getByRole('button', { name: 'Update' }));
  await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
  expect(api.updateBlog).not.toHaveBeenCalled();
});

test('changes to a post that was deleted can still be opened', async () => {
  store.set('post:p.md', { ...base, key: 'post:p.md', postId: 'p.md', title: 'Mine', base, images: {}, updatedAt: 1 });
  vi.mocked(api.getBlog).mockRejectedValue({ response: { status: 404 } });
  open('/blog/p/edit');
  expect(await screen.findByLabelText('Title')).toHaveValue('Mine');
  expect(screen.getByText(/no longer exists/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Publish' })).toBeEnabled();
});
