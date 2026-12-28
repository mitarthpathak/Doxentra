import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

const RELOADED_KEY = 'doxentra_chunk_reload';
/** After a deployment an open tab asks for files that no longer exist. */
const isMissingChunk = (error: Error) =>
  /dynamically imported module|Importing a module script failed|error loading dynamically/i.test(error.message);

/** Keeps one broken screen from blanking the whole app. Give it a key that changes with the screen. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[UI] screen failed:', error, info.componentStack);
    if (!isMissingChunk(error)) return;
    try {
      // Once per minute at most, so a real outage cannot cause a reload loop.
      const last = Number(sessionStorage.getItem(RELOADED_KEY) || 0);
      if (Date.now() - last < 60_000) return;
      sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
      window.location.reload();
    } catch {
      /* storage unavailable: leave the message on screen */
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="max-w-xl mx-auto py-24 px-6 text-center space-y-4" data-testid="screen-error">
        <span aria-hidden="true" className="material-symbols-outlined text-6xl text-slate-300 dark:text-slate-600">
          error
        </span>
        <h2 className="text-2xl font-headline font-bold">This screen could not be shown</h2>
        <p className="text-sm text-on-surface-variant">
          Your saved documents are not affected. Reload the page, or continue on another screen.
        </p>
        <button
          onClick={() => window.location.reload()}
          className="px-5 py-2.5 bg-primary text-on-primary rounded-full text-sm font-bold hover:opacity-90"
        >
          Reload page
        </button>
      </div>
    );
  }
}
