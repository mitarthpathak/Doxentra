import { useSyncExternalStore } from 'react';

export type Screen =
  'hero' | 'upload' | 'document' | 'graph' | 'details' | 'history' | 'insights' | 'search' | 'packets';
export interface Route {
  screen: Screen;
  documentId: string | null;
}

export const SCREEN_TITLES: Record<Screen, string> = {
  hero: 'Home',
  upload: 'Upload',
  document: 'Extract',
  graph: 'Graph',
  details: 'Details',
  history: 'History',
  insights: 'Insights',
  search: 'Search',
  packets: 'Packets',
};

/**
 * Addresses live in the hash (#/document/<id>), so the back button, reload and
 * shared links work on any static host without rewrite rules.
 */
export function parseRoute(hash: string): Route {
  const [name = '', id] = hash.replace(/^#\/?/, '').split('/');
  const screen = Object.hasOwn(SCREEN_TITLES, name) ? (name as Screen) : 'hero';
  let documentId: string | null = null;
  try {
    documentId = screen === 'document' && id ? decodeURIComponent(id) : null;
  } catch {
    /* a mangled link: open the screen without a document */
  }
  return { screen, documentId };
}

const hashOf = (screen: Screen, documentId?: string | null) =>
  screen === 'hero'
    ? '#/'
    : `#/${screen}${screen === 'document' && documentId ? `/${encodeURIComponent(documentId)}` : ''}`;

const listeners = new Set<() => void>();
const notify = () => listeners.forEach(fn => fn());
let current = parseRoute(window.location.hash);
let currentHash = window.location.hash;

window.addEventListener('popstate', () => {
  if (window.location.hash === currentHash) return;
  currentHash = window.location.hash;
  current = parseRoute(currentHash);
  notify();
});

/** Go to a screen. Replaces the entry instead of adding one when nothing changes for the reader. */
export function navigate(screen: Screen, documentId: string | null = null, { replace = false } = {}) {
  const hash = hashOf(screen, documentId);
  if (hash === currentHash) return;
  window.history[replace ? 'replaceState' : 'pushState'](null, '', hash);
  currentHash = hash;
  current = parseRoute(hash);
  notify();
}

export function useRoute(): Route {
  return useSyncExternalStore(
    fn => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => current,
  );
}
