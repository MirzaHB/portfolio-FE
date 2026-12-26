import React from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import AdminRoute from '../Components/auth/AdminRoute';
import { AuthProvider } from './AuthProvider';

const { account, instance } = vi.hoisted(() => {
  const user = { username: 'a@b.c', homeAccountId: '1' };
  return {
    account: user,
    instance: { getAllAccounts: () => [user], setActiveAccount: () => {}, acquireTokenSilent: async () => ({ accessToken: 't' }) },
  };
});
vi.mock('@azure/msal-react', () => ({
  useIsAuthenticated: () => true, useAccount: () => account, useMsal: () => ({ instance }),
}));

let respond: () => { ok: boolean; status: number; json?: () => Promise<unknown> };
const infoRequests = () => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith('/user/info')).length;
const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.endsWith('/user/info') ? respond() : { ok: false })));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const show = () => render(
  <AuthProvider>
    <AdminRoute><p>first</p></AdminRoute>
    <AdminRoute><p>second</p></AdminRoute>
  </AuthProvider>
);

test('admins are looked up once for every component, and never told they lack access while it loads', async () => {
  respond = () => ({ ok: true, status: 200, json: async () => ({ isAdmin: true }) });
  show();
  expect(screen.queryByText(/access required/i)).not.toBeInTheDocument();
  expect(await screen.findByText('first')).toBeInTheDocument();
  expect(screen.getByText('second')).toBeInTheDocument();
  expect(infoRequests()).toBe(1);
});

test('when the API is down it gives up after a few tries, and can be asked again', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  respond = () => ({ ok: false, status: 500 });
  show();
  await advance(60_000);
  expect(infoRequests()).toBe(3);

  respond = () => ({ ok: true, status: 200, json: async () => ({ isAdmin: true }) });
  await user.click(screen.getAllByRole('button', { name: 'Try again' })[0]);
  expect(await screen.findByText('first')).toBeInTheDocument();
});
