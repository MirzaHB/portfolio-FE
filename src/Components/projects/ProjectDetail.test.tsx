import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import * as projectApi from '../../api/project-api';
import ProjectDetail from './ProjectDetail';

vi.mock('../../auth/useAuth', () => {
  const auth = { hasCrudRole: () => false, getAccessToken: async () => null };
  return { useAuth: () => auth };
});

const open = (id: string) =>
  render(
    <MemoryRouter initialEntries={[`/projects/${id}`]}>
      <Routes>
        <Route path="/projects/:id" element={<ProjectDetail />} />
      </Routes>
    </MemoryRouter>
  );

test('uses the built-in project when the projects endpoint is not deployed', async () => {
  vi.spyOn(projectApi, 'getProject').mockRejectedValue({ response: { status: 404, data: '' } });
  open('callthread');
  expect(await screen.findByRole('heading', { level: 1, name: 'CallThread' })).toBeInTheDocument();
});

test('says the project is missing when the API answers that it does not exist', async () => {
  vi.spyOn(projectApi, 'getProject').mockRejectedValue({
    response: { status: 404, data: { error: 'Project not found' } },
  });
  open('callthread');
  expect(await screen.findByText("That project isn't here")).toBeInTheDocument();
});
