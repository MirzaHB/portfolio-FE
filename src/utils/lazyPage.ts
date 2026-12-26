import { lazy, type ComponentType } from 'react';

const KEY = 'reloadedForUpdate';

/**
 * A page that loads when it's first opened. A new deploy removes the old files,
 * so a tab left open from before it can't fetch them; reload to get the new
 * version, but not over and over if the problem is something else.
 */
export const lazyPage = (load: () => Promise<{ default: ComponentType }>) =>
  lazy(() => load().catch(error => {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 60_000) throw error;
    sessionStorage.setItem(KEY, String(Date.now()));
    window.location.reload();
    // Keep showing the loader until the reload takes over.
    return new Promise<never>(() => {});
  }));
