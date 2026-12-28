import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { apiFetch } from '../lib/api';
import { SCREEN_TITLES, type Screen } from '../lib/router';
import type { SearchHit } from '../types';
import { cn } from '../lib/utils';
import { Dialog } from './Dialog';

export interface Command {
  id: string;
  label: string;
  hint?: string;
  icon: string;
  run: () => unknown;
}

const SCREEN_ICONS: Record<Screen, string> = {
  hero: 'auto_awesome',
  upload: 'upload_file',
  document: 'plagiarism',
  graph: 'account_tree',
  details: 'description',
  history: 'history',
  insights: 'bar_chart',
  search: 'search',
  packets: 'fact_check',
};
export const screenCommands = (go: (screen: Screen) => void): Command[] =>
  (Object.keys(SCREEN_TITLES) as Screen[]).map(screen => ({
    id: `go-${screen}`,
    label: `Go to ${SCREEN_TITLES[screen]}`,
    icon: SCREEN_ICONS[screen],
    run: () => go(screen),
  }));

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  commands: Command[];
  onOpenHit: (hit: SearchHit) => Promise<void>;
  /** Values on screen are masked, so do not show search excerpts. */
  masked: boolean;
}

/** Ctrl/⌘ K: jump to a screen, run an action, or find a document by anything written in it. */
export function CommandPalette({ isOpen, onClose, commands, onOpenHit, masked }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const q = query.trim();

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setHits([]);
      setError(null);
    }
  }, [isOpen]);

  useEffect(() => {
    setHits([]);
    setError(null);
    setSearching(false);
    if (!isOpen || masked || q.length < 2) return;
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(() => {
      apiFetch<{ results: SearchHit[] }>(`/search?${new URLSearchParams({ q })}`)
        .then(data => {
          if (cancelled) return;
          // One line per document: its best match.
          const seen = new Set<string>();
          setHits(data.results.filter(h => !seen.has(h.documentId) && seen.add(h.documentId)).slice(0, 6));
        })
        .catch(() => {
          /* navigation still works without search */
        })
        .finally(() => !cancelled && setSearching(false));
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, isOpen, masked]);

  const items = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const matching = commands.filter(c => words.every(w => `${c.label} ${c.hint || ''}`.toLowerCase().includes(w)));
    const found: Command[] = hits.map(hit => ({
      id: `doc-${hit.documentId}`,
      label: hit.title || hit.filename,
      hint: hit.label ? `${hit.label}: ${hit.snippet}` : hit.snippet,
      icon: 'description',
      run: () => onOpenHit(hit),
    }));
    return [...matching, ...found];
  }, [q, commands, hits, onOpenHit]);

  useEffect(() => setActive(0), [q]);
  const index = Math.min(active, Math.max(0, items.length - 1));
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [index, items.length]);

  const choose = async (command: Command | undefined) => {
    if (!command) return;
    try {
      await command.run();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open that.');
    }
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const move = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (move && items.length) {
      e.preventDefault();
      setActive((index + move + items.length) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      void choose(items[index]);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} label="Command palette" className="max-w-xl" top>
      <div data-testid="command-palette">
        <div className="flex items-center gap-3 px-5 border-b border-slate-100 dark:border-slate-700">
          <span aria-hidden="true" className="material-symbols-outlined text-slate-400">
            search
          </span>
          <input
            data-autofocus
            role="combobox"
            aria-expanded="true"
            aria-controls="command-list"
            aria-activedescendant={items[index] ? `command-${items[index].id}` : undefined}
            aria-label="Search documents and commands"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={masked ? 'Type a command…' : 'Find a document or type a command…'}
            className="flex-1 min-w-0 py-4 bg-transparent text-base sm:text-sm text-on-surface placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="hidden sm:block text-[10px] font-bold text-slate-400 border border-slate-200 dark:border-slate-600 rounded px-1.5 py-0.5">
            Esc
          </kbd>
        </div>
        <ul
          ref={list}
          id="command-list"
          role="listbox"
          aria-label="Results"
          className="max-h-[50vh] overflow-y-auto p-2"
        >
          {items.map((c, i) => (
            <li
              key={c.id}
              id={`command-${c.id}`}
              role="option"
              aria-selected={i === index}
              onMouseMove={() => setActive(i)}
              onClick={() => choose(c)}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer text-sm',
                i === index && 'bg-primary/10',
              )}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-lg text-primary">
                {c.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium truncate">{c.label}</span>
                {c.hint && <span className="block text-xs text-on-surface-variant truncate">{c.hint}</span>}
              </span>
            </li>
          ))}
          {!items.length && (
            <li role="presentation" className="px-3 py-6 text-center text-sm text-on-surface-variant">
              {searching ? 'Searching your documents…' : 'Nothing found.'}
            </li>
          )}
        </ul>
        <p
          role={error ? 'alert' : 'status'}
          className={cn('px-5 pb-3 text-xs', error ? 'text-red-600 dark:text-red-300' : 'sr-only')}
        >
          {error || `${items.length} results`}
        </p>
      </div>
    </Dialog>
  );
}
