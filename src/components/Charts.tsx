import { useState } from 'react';
import type { ReactNode } from 'react';
import { cn } from '../lib/utils';

// One series, one colour: this cyan has 3:1 contrast on both card surfaces.
const FILL = 'bg-[#0891b2]';

/** The numbers behind a chart, for screen readers, copying and exact values. */
export function DataTable({
  caption,
  columns,
  rows,
}: {
  caption: string;
  columns: string[];
  rows: (string | number)[][];
}) {
  return (
    <details className="mt-4 text-xs">
      <summary className="cursor-pointer font-bold text-primary w-fit py-1">View as table</summary>
      <div className="overflow-x-auto mt-2">
        <table className="w-full text-left">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((c, i) => (
                <th
                  key={c}
                  scope="col"
                  className={cn('py-1.5 pr-3 font-bold text-on-surface-variant', i > 0 && 'text-right')}
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-slate-200 dark:border-slate-700">
                {r.map((v, j) => (
                  <td key={j} className={cn('py-1.5 pr-3', j > 0 && 'text-right tabular-nums')}>
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function Tooltip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      role="presentation"
      className={cn(
        'pointer-events-none absolute z-10 whitespace-nowrap rounded-lg bg-slate-800 dark:bg-slate-900 text-white px-2.5 py-1.5 text-[11px] shadow-lg border border-transparent dark:border-slate-600',
        className,
      )}
    >
      {children}
    </span>
  );
}

export interface BarItem {
  key: string;
  label: string;
  value: number;
  display: string;
  note?: string;
  onClick?: () => void;
}

/** Ranked horizontal bars, each with its name and value. */
export function BarList({ items, label }: { items: BarItem[]; label: string }) {
  const max = Math.max(...items.map(i => i.value), 0) || 1;
  return (
    <ul aria-label={label} className="space-y-3">
      {items.map(item => {
        const row = (
          <>
            <span className="flex justify-between gap-3 text-xs mb-1">
              <span className="truncate">{item.label}</span>
              <span className="font-bold tabular-nums shrink-0">{item.display}</span>
            </span>
            <span className="block h-2.5" aria-hidden="true">
              <span
                className={cn('block h-full rounded-r-[4px] group-hover:brightness-110', FILL)}
                style={{ width: `${(Math.max(0, item.value) / max) * 100}%`, minWidth: item.value > 0 ? 3 : 0 }}
              />
            </span>
          </>
        );
        return (
          <li key={item.key} title={item.note}>
            {item.onClick ? (
              <button
                type="button"
                onClick={item.onClick}
                className="group block w-full text-left rounded-lg hover:text-primary"
              >
                {row}
              </button>
            ) : (
              <span className="group block">{row}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** A clean axis maximum (1, 2, 2.5 or 5 × 10ⁿ per step) for two gridlines above zero. */
export function axisMax(value: number) {
  if (value <= 0) return 2;
  const step = value / 2;
  const power = 10 ** Math.floor(Math.log10(step));
  return 2 * power * ([1, 2, 2.5, 5, 10].find(m => m * power >= step) || 10);
}

export interface Column {
  key: string;
  tick: string;
  label: string;
  value: number;
  display: string;
  note?: string;
}

/** Columns over time. The highest is labelled; every value shows on hover and focus. */
export function ColumnChart({
  columns,
  format,
  label,
}: {
  columns: Column[];
  format: (n: number) => string;
  label: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = axisMax(Math.max(...columns.map(c => c.value)));
  const highest = columns.reduce((best, c, i) => (c.value > columns[best].value ? i : best), 0);
  return (
    <div role="group" aria-label={label} className="flex gap-2 text-[10px] text-on-surface-variant pt-5">
      <div className="relative h-40 w-10 shrink-0 text-right tabular-nums" aria-hidden="true">
        {[1, 0.5, 0].map(t => (
          <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - t) * 100}%` }}>
            {format(max * t)}
          </span>
        ))}
      </div>
      <div className="flex-1 min-w-0">
        <div className="relative h-40">
          {[1, 0.5, 0].map(t => (
            <span
              key={t}
              aria-hidden="true"
              className="absolute inset-x-0 border-t border-slate-200 dark:border-slate-700"
              style={{ top: `${(1 - t) * 100}%` }}
            />
          ))}
          <div className="absolute inset-0 flex">
            {columns.map((c, i) => (
              <div
                key={c.key}
                tabIndex={0}
                role="img"
                aria-label={`${c.label}: ${c.display}${c.note ? `, ${c.note}` : ''}`}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="relative flex-1 min-w-0 h-full flex items-end justify-center px-px rounded focus-visible:outline-2 focus-visible:outline-primary"
              >
                <div
                  className={cn(
                    'w-full max-w-6 rounded-t-[4px] transition-[filter]',
                    FILL,
                    active === i && 'brightness-125',
                  )}
                  style={{ height: `${(Math.max(0, c.value) / max) * 100}%`, minHeight: c.value > 0 ? 3 : 0 }}
                />
                {active === null && i === highest && c.value > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute font-bold text-on-surface whitespace-nowrap"
                    style={{ bottom: `calc(${(c.value / max) * 100}% + 4px)` }}
                  >
                    {format(c.value)}
                  </span>
                )}
                {active === i && (
                  <Tooltip
                    className={cn(
                      'bottom-full mb-1',
                      i < columns.length / 3
                        ? 'left-0'
                        : i > (columns.length * 2) / 3
                          ? 'right-0'
                          : 'left-1/2 -translate-x-1/2',
                    )}
                  >
                    <strong className="block text-xs">{c.display}</strong>
                    {c.label}
                    {c.note ? ` · ${c.note}` : ''}
                  </Tooltip>
                )}
              </div>
            ))}
          </div>
        </div>
        <div className="flex mt-1.5" aria-hidden="true">
          {columns.map((c, i) => (
            <span
              key={c.key}
              className={cn('flex-1 min-w-0 text-center', (columns.length - 1 - i) % 2 === 1 && 'max-sm:invisible')}
            >
              {c.tick}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export interface Part {
  key: string;
  label: string;
  value: number;
  color: string;
  icon: string;
}

/** One whole split into states, each with an icon, name and number. */
export function StateBar({ parts, label }: { parts: Part[]; label: string }) {
  const total = parts.reduce((n, p) => n + p.value, 0) || 1;
  return (
    <div>
      <div
        role="img"
        aria-label={`${label}: ${parts.map(p => `${p.label} ${p.value}`).join(', ')}`}
        className="flex gap-0.5 h-2 rounded-full overflow-hidden"
      >
        {parts
          .filter(p => p.value > 0)
          .map(p => (
            <span
              key={p.key}
              title={`${p.label}: ${p.value} (${Math.round((p.value / total) * 100)}%)`}
              className={p.color}
              style={{ flexGrow: p.value, flexBasis: 0 }}
            />
          ))}
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-2 mt-3 text-xs" aria-hidden="true">
        {parts.map(p => (
          <li key={p.key} className="flex items-center gap-1.5">
            <span className={cn('w-2.5 h-2.5 rounded-sm', p.color)} />
            <span className="material-symbols-outlined text-sm text-on-surface-variant">{p.icon}</span>
            {p.label} <strong className="tabular-nums">{p.value}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
