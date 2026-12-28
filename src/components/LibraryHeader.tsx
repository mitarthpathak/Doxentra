import type { ReactNode } from 'react';
import { cn } from '../lib/utils';

/** Heading of the library with its two views: the documents, and what they add up to. */
export function LibraryHeader({
  active,
  onSwitch,
  description,
  children,
}: {
  active: 'history' | 'insights';
  onSwitch: () => void;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-4 max-md:gap-4">
      <div className="max-w-xl">
        <h2 className="phone-title text-4xl md:text-5xl font-headline font-bold mb-4 max-md:mb-2">
          {active === 'history' ? 'Your Library' : 'Insights'}
        </h2>
        <p className="text-on-surface-variant leading-relaxed max-md:text-[15px] max-md:leading-snug">{description}</p>
        {children}
      </div>
      <div className="segmented flex gap-2 shrink-0" role="group" aria-label="Library view">
        {(
          [
            ['history', 'folder_open', 'Documents'],
            ['insights', 'bar_chart', 'Insights'],
          ] as const
        ).map(([key, icon, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={active === key}
            onClick={() => key !== active && onSwitch()}
            data-testid={`library-${key}`}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-full text-[10px] font-bold uppercase transition-colors',
              active === key ? 'bg-primary text-on-primary' : 'bg-primary/10 text-primary hover:bg-primary/20',
            )}
          >
            <span aria-hidden="true" className="material-symbols-outlined text-sm">
              {icon}
            </span>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
