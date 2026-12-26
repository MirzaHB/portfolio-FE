import { lazy, type ComponentType } from 'react';

const KEY = 'reloadedForUpdate';
const PARAM = 'updated';

/**
 * Loads the current address again as a new one, because Cloudflare can keep
 * serving the old page at the usual address for hours after a deploy.
 */
export const freshUrl = (href: string, now = Date.now()): string => {
  const url = new URL(href);
  url.searchParams.set(PARAM, now.toString(36));
  return url.href;
};

/** Takes the marker back out of the address bar once the new version is running. */
export const cleanUrl = (href: string): string => {
  const url = new URL(href);
  url.searchParams.delete(PARAM);
  return url.href;
};

if (window.location.search.includes(`${PARAM}=`)) {
  window.history.replaceState(window.history.state, '', cleanUrl(window.location.href));
}

/**
 * A page that loads when it's first opened. A new deploy removes the old files,
 * so a page from before it can't fetch them; get the new version, but not over
 * and over if the problem is something else.
 */
export const lazyPage = (load: () => Promise<{ default: ComponentType }>) =>
  lazy(() => load().catch(error => {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 60_000) throw error;
    sessionStorage.setItem(KEY, String(Date.now()));
    window.location.replace(freshUrl(window.location.href));
    // Keep showing the loader until the new page takes over.
    return new Promise<never>(() => {});
  }));
