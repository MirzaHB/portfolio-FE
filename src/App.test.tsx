import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import App from './App';

vi.mock('@azure/msal-react', () => ({
  useIsAuthenticated: () => false,
  useAccount: () => null,
  useMsal: () => ({
    accounts: [],
    instance: {
      acquireTokenSilent: vi.fn(),
      getAllAccounts: vi.fn(() => []),
      loginRedirect: vi.fn(),
      logoutRedirect: vi.fn(),
      setActiveAccount: vi.fn(),
    },
  }),
}));

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }));
  window.history.pushState({}, '', '/');
});

test('renders the portfolio home page', () => {
  render(<App />);
  const intro = screen.getByRole('heading', { level: 1, name: /i'm hassan/i });
  expect(within(intro).getByRole('link', { name: 'photos' })).toHaveAttribute('href', '/photos');
  expect(within(intro).getByRole('link', { name: 'write' })).toHaveAttribute('href', '/blog');
});

test('a newly opened page starts at the top', () => {
  const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  render(<App />);
  expect(scrollTo).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('link', { name: 'Projects' }));
  expect(scrollTo).toHaveBeenCalledWith(0, 0);
});

test('the theme is only remembered once chosen', () => {
  localStorage.clear();
  render(<App />);
  expect(localStorage.getItem('theme')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /switch to dark mode/i }));
  expect(localStorage.getItem('theme')).toBe('dark');
  expect(document.documentElement).toHaveClass('dark-theme');
});

test('when a song ends the next one plays', async () => {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  const { container } = render(<App />);
  const audio = container.querySelector('audio')!;
  const first = audio.src;
  // Browsers report a pause just before the end.
  fireEvent.pause(audio);
  fireEvent.ended(audio);
  await waitFor(() => expect(audio.src).not.toBe(first));
  expect(play).toHaveBeenCalled();
});
