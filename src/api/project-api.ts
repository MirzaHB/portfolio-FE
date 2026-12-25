import apiClient from './api-client';
import { PROJECTS as STATIC_PROJECTS } from '../data/projects';

export interface ProjectPhoto {
  id: string;
  blobName: string;
  url: string;
  caption?: string | null;
  width?: number | null;
  height?: number | null;
}

export interface Project {
  id: string;
  title: string;
  summary?: string | null;
  /** Markdown write-up. Only present when fetching a single project. */
  body?: string | null;
  tech: string[];
  timeframe?: string | null;
  repoUrl?: string | null;
  liveUrl?: string | null;
  /** Blog post id for a longer write-up on the blog. */
  blogId?: string | null;
  featured: boolean;
  published: boolean;
  sortOrder: number;
  /** Display order; the first photo is the cover. */
  photos: ProjectPhoto[];
  createdDate?: string;
  updatedDate?: string;
}

export interface ProjectInput {
  title: string;
  summary?: string;
  body?: string;
  tech: string[];
  timeframe?: string;
  repoUrl?: string;
  liveUrl?: string;
  blogId?: string;
  featured: boolean;
  published: boolean;
  sortOrder: number;
  /** On update: photo order and captions. */
  photos?: { id: string; caption?: string }[];
}

const authHeader = (token?: string | null) =>
  token ? { Authorization: `Bearer ${token}` } : undefined;

/**
 * The projects that lived in src/data/projects.ts before projects moved to the
 * API. Shown only when the API can't be reached (for example before the backend
 * with the projects endpoints is deployed), so the site never shows an empty
 * Projects section because of an outage.
 */
export const FALLBACK_PROJECTS: Project[] = STATIC_PROJECTS.map((p, i) => ({
  id: p.id,
  title: p.title,
  summary: p.summary,
  body: p.body,
  tech: p.tech,
  timeframe: p.timeframe,
  repoUrl: p.repoUrl,
  liveUrl: p.liveUrl,
  blogId: p.blogId,
  featured: !!p.featured,
  published: true,
  sortOrder: i,
  photos: (p.photos ?? []).map(photo => ({ ...photo, blobName: '' })),
}));

/** Pass a token to include drafts (admins only). */
export const getProjects = async (token?: string | null): Promise<Project[]> => {
  const response = await apiClient.get<Project[]>('/projects', { headers: authHeader(token) });
  return response.data;
};

/** Like getProjects, but falls back to the built-in list if the API is unreachable. */
export const getProjectsOrFallback = async (token?: string | null): Promise<Project[]> => {
  try {
    return await getProjects(token);
  } catch {
    return FALLBACK_PROJECTS;
  }
};

export const getProject = async (id: string, token?: string | null): Promise<Project> => {
  const response = await apiClient.get<Project>(`/projects/${encodeURIComponent(id)}`, {
    headers: authHeader(token),
  });
  return response.data;
};

export const createProject = async (input: ProjectInput, token: string): Promise<Project> => {
  const response = await apiClient.post<Project>('/projects', input, { headers: authHeader(token) });
  return response.data;
};

export const updateProject = async (id: string, input: ProjectInput, token: string): Promise<Project> => {
  const response = await apiClient.put<Project>(`/projects/${encodeURIComponent(id)}`, input, {
    headers: authHeader(token),
  });
  return response.data;
};

export const deleteProject = async (id: string, token: string): Promise<void> => {
  await apiClient.delete(`/projects/${encodeURIComponent(id)}`, { headers: authHeader(token) });
};

export const addProjectPhoto = async (
  id: string,
  photo: { file: File; width?: number; height?: number; caption?: string },
  token: string
): Promise<ProjectPhoto> => {
  const form = new FormData();
  form.append('photo', photo.file);
  if (photo.caption) form.append('caption', photo.caption);
  if (photo.width) form.append('width', String(photo.width));
  if (photo.height) form.append('height', String(photo.height));

  const response = await apiClient.post<ProjectPhoto>(`/projects/${encodeURIComponent(id)}/photos`, form, {
    headers: { ...authHeader(token), 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
  });
  return response.data;
};

export const deleteProjectPhoto = async (id: string, photoId: string, token: string): Promise<void> => {
  await apiClient.delete(`/projects/${encodeURIComponent(id)}/photos/${encodeURIComponent(photoId)}`, {
    headers: authHeader(token),
  });
};

/** Pulls the API's { error } message out of an axios error, if there is one. */
export const apiErrorMessage = (err: unknown, fallback: string): string => {
  const e = err as { response?: { data?: { error?: string } }; message?: string };
  return e.response?.data?.error || e.message || fallback;
};
