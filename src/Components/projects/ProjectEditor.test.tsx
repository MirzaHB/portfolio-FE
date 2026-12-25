import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, test, vi } from 'vitest';
import ProjectEditor from './ProjectEditor';
import * as api from '../../api/project-api';

vi.mock('../../auth/useAuth', () => ({
  useAuth: () => ({ getAccessToken: async () => 'token' }),
}));

vi.mock('../../api/blog-api', () => ({
  getBlogs: vi.fn().mockResolvedValue([]),
  sortBlogsByDate: (b: unknown[]) => b,
}));

// Resizing needs a real canvas; here it just passes the file through.
vi.mock('../../utils/prepareImage', () => ({
  prepareImage: async (file: File) => ({ file, width: 800, height: 600 }),
}));

vi.mock('../../api/project-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/project-api')>();
  return {
    ...actual,
    getProject: vi.fn(),
    createProject: vi.fn(),
    updateProject: vi.fn(),
    deleteProject: vi.fn(),
    addProjectPhoto: vi.fn(),
    deleteProjectPhoto: vi.fn(),
  };
});

const photo = (id: string, caption = ''): api.ProjectPhoto => ({
  id, blobName: `p/${id}.jpg`, url: `https://cdn/${id}.jpg`, caption,
});

const existing: api.Project = {
  id: 'airnode',
  title: 'AirNode',
  summary: 'Summary',
  body: 'Body',
  tech: ['C#', 'React'],
  featured: true,
  published: true,
  sortOrder: 0,
  photos: [photo('a', 'first'), photo('b'), photo('c')],
};

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/projects/new" element={<ProjectEditor key="new" />} />
        <Route path="/projects/:id/edit" element={<ProjectEditor key="edit" />} />
        <Route path="/projects" element={<p>projects list</p>} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  vi.mocked(api.getProject).mockResolvedValue(structuredClone(existing));
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});

test('creating a project uploads queued photos with their captions, then opens the editor for it', async () => {
  const user = userEvent.setup();
  vi.mocked(api.createProject).mockResolvedValue({ ...existing, id: 'new-thing', photos: [] });
  vi.mocked(api.addProjectPhoto).mockResolvedValue(photo('x'));
  vi.mocked(api.getProject).mockResolvedValue({ ...existing, id: 'new-thing', title: 'New thing', photos: [photo('x')] });

  renderAt('/projects/new');

  await user.type(screen.getByLabelText(/^title/i), 'New thing');
  await user.type(screen.getByLabelText(/built with/i), 'Go,  Rust , ');
  const file = new File(['x'], 'shot.png', { type: 'image/png' });
  await user.upload(screen.getByLabelText(/add photos/i), file);
  await user.type(screen.getByLabelText(/caption for new photo 1/i), 'Hello');

  await user.click(screen.getByRole('button', { name: /create project/i }));

  await waitFor(() => expect(api.createProject).toHaveBeenCalled());
  const input = vi.mocked(api.createProject).mock.calls[0][0];
  expect(input.title).toBe('New thing');
  expect(input.tech).toEqual(['Go', 'Rust']);

  expect(api.addProjectPhoto).toHaveBeenCalledWith(
    'new-thing',
    expect.objectContaining({ caption: 'Hello', width: 800, height: 600 }),
    'token'
  );
  expect(await screen.findByText('Project created.')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: /edit new thing/i })).toBeInTheDocument();
});

test('a failed photo upload after create still lands on the edit page instead of allowing a second create', async () => {
  const user = userEvent.setup();
  vi.mocked(api.createProject).mockResolvedValue({ ...existing, id: 'new-thing', photos: [] });
  vi.mocked(api.addProjectPhoto).mockRejectedValue({ response: { data: { error: 'Photo too large' } } });
  vi.mocked(api.getProject).mockResolvedValue({ ...existing, id: 'new-thing', title: 'New thing', photos: [] });

  renderAt('/projects/new');
  await user.type(screen.getByLabelText(/^title/i), 'New thing');
  await user.upload(screen.getByLabelText(/add photos/i), new File(['x'], 'big.png', { type: 'image/png' }));
  await user.click(screen.getByRole('button', { name: /create project/i }));

  expect(await screen.findByRole('alert')).toHaveTextContent(/photo too large/i);
  expect(screen.getByRole('button', { name: /save changes/i })).toBeInTheDocument();
  expect(api.createProject).toHaveBeenCalledTimes(1);
});

test('saving sends the new photo order and captions', async () => {
  const user = userEvent.setup();
  vi.mocked(api.updateProject).mockImplementation(async (_id, input) => ({
    ...existing,
    photos: input.photos!.map(p => photo(p.id, p.caption)),
  }));

  renderAt('/projects/airnode/edit');
  const list = await screen.findAllByRole('listitem');
  expect(list).toHaveLength(3);

  // Make the third photo the cover, and caption the second one.
  await user.click(within(list[2]).getByRole('button', { name: /make cover/i }));
  await user.type(screen.getByLabelText(/caption for photo 2/i), 'now second');
  await user.click(screen.getByRole('button', { name: /save changes/i }));

  await waitFor(() => expect(api.updateProject).toHaveBeenCalled());
  const [id, input] = vi.mocked(api.updateProject).mock.calls[0];
  expect(id).toBe('airnode');
  expect(input.photos).toEqual([
    { id: 'c', caption: undefined },
    { id: 'a', caption: 'firstnow second' },
    { id: 'b', caption: undefined },
  ]);
  expect(await screen.findByText('Saved.')).toBeInTheDocument();
});

test('a title is required before anything is sent', async () => {
  const user = userEvent.setup();
  renderAt('/projects/new');

  // Bypass the browser's own required check to hit the editor's.
  screen.getByLabelText(/^title/i).removeAttribute('required');
  await user.click(screen.getByRole('button', { name: /create project/i }));

  expect(await screen.findByRole('alert')).toHaveTextContent(/give the project a title/i);
  expect(api.createProject).not.toHaveBeenCalled();
});

test('deleting a photo asks first and only removes it after the API confirms', async () => {
  const user = userEvent.setup();
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  vi.mocked(api.deleteProjectPhoto).mockResolvedValue();

  renderAt('/projects/airnode/edit');
  const rows = await screen.findAllByRole('listitem');

  await user.click(within(rows[1]).getByRole('button', { name: /^delete$/i }));
  expect(api.deleteProjectPhoto).not.toHaveBeenCalled();

  await user.click(within(rows[1]).getByRole('button', { name: /^delete$/i }));
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2));
  expect(api.deleteProjectPhoto).toHaveBeenCalledWith('airnode', 'b', 'token');
  expect(confirm).toHaveBeenCalledTimes(2);
});
