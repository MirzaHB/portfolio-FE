import { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { vi } from 'vitest';
import apiClient from './api-client';

const dropped = (config: InternalAxiosRequestConfig) =>
  new AxiosError('Network Error', 'ERR_NETWORK', config);

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

test('repeats a read whose connection was dropped', async () => {
  let calls = 0;
  const response = await apiClient.get('/photos', {
    adapter: async config => {
      if (++calls === 1) throw dropped(config);
      return { data: 'ok', status: 200, statusText: 'OK', headers: {}, config };
    },
  });
  expect(response.data).toBe('ok');
  expect(calls).toBe(2);
});

test('gives up after two repeats', async () => {
  let calls = 0;
  const adapter = async (config: InternalAxiosRequestConfig) => { calls++; throw dropped(config); };
  await expect(apiClient.get('/photos', { adapter })).rejects.toThrow('Network Error');
  expect(calls).toBe(3);
});

test('never repeats a write', async () => {
  let calls = 0;
  const adapter = async (config: InternalAxiosRequestConfig) => { calls++; throw dropped(config); };
  await expect(apiClient.post('/projects', {}, { adapter })).rejects.toThrow('Network Error');
  expect(calls).toBe(1);
});

test('explains a refused admin action', async () => {
  const adapter = async (config: InternalAxiosRequestConfig) => {
    throw new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, undefined,
      { data: '', status: 403, statusText: 'Forbidden', headers: {}, config });
  };
  await expect(apiClient.delete('/blogs/x', { adapter })).rejects.toThrow(/admin privileges required/i);
});
