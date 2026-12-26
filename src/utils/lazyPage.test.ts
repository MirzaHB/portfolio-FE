import { expect, test } from 'vitest';
import { cleanUrl, freshUrl } from './lazyPage';

test('the address used to get past a cached page keeps everything else, and cleans up after itself', () => {
  const href = 'https://hassanbaig.ca/blog/post?tag=a#setup';
  const fresh = freshUrl(href, 1000);
  expect(fresh).toBe('https://hassanbaig.ca/blog/post?tag=a&updated=rs#setup');
  expect(cleanUrl(fresh)).toBe(href);
});
