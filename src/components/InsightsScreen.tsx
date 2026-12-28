import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { apiFetch, downloadFile, percent } from '../lib/api';
import type { Insights } from '../types';
import { cn } from '../lib/utils';
import { BarList, ColumnChart, DataTable, StateBar } from './Charts';
import { LibraryHeader } from './LibraryHeader';

const LIST_LENGTH = 5;
const card =
  'phone-panel bg-surface-container-low rounded-[32px] border border-slate-200 dark:border-slate-700 shadow-sm p-6 md:p-8 min-w-0';
const row =
  'w-full text-left flex items-center gap-3 p-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-primary/40 disabled:opacity-60 transition-colors';
const money = (currency: string, compact = false) => {
  const known = /^[A-Z]{3}$/.test(currency);
  const format = new Intl.NumberFormat('en-IN', {
    ...(known ? { style: 'currency' as const, currency } : {}),
    maximumFractionDigits: compact ? 1 : 0,
    ...(compact ? { notation: 'compact' as const } : {}),
  });
  return (n: number) => format.format(n);
};
const monthName = (month: string, style: 'short' | 'long') =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', {
    month: style,
    ...(style === 'long' ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });
const dayName = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
/** "tomorrow", "in 10 days", "2 years ago" */
const inDays = (days: number) => {
  const size = Math.abs(days);
  const text =
    size < 60
      ? relative.format(days, 'day')
      : size < 365
        ? relative.format(Math.round(days / 30.4), 'month')
        : relative.format(Math.round(days / 365.25), 'year');
  return text[0].toUpperCase() + text.slice(1);
};

function Card({
  title,
  note,
  action,
  children,
  className,
  testId,
}: {
  title: string;
  note?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  return (
    <section aria-label={title} className={cn(card, className)} data-testid={testId}>
      <div className="flex justify-between items-start gap-4 mb-5">
        <div>
          <h3 className="text-lg font-headline font-bold">{title}</h3>
          {note && <p className="text-xs text-on-surface-variant mt-0.5">{note}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="phone-stat bg-surface-container-low rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm p-5">
      <p className="text-xs text-on-surface-variant">{label}</p>
      <p className="text-3xl font-semibold mt-1">{value}</p>
      {note && <p className="text-xs text-on-surface-variant mt-1">{note}</p>}
    </div>
  );
}

function Expandable<T>({ items, render, noun }: { items: T[]; render: (item: T) => ReactNode; noun: string }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ul className="space-y-2">{(all ? items : items.slice(0, LIST_LENGTH)).map(render)}</ul>
      {items.length > LIST_LENGTH && (
        <button
          type="button"
          onClick={() => setAll(v => !v)}
          aria-expanded={all}
          className="mt-3 text-xs font-bold text-primary py-1"
        >
          {all ? 'Show fewer' : `Show all ${items.length} ${noun}`}
        </button>
      )}
    </>
  );
}

interface InsightsScreenProps {
  onOpenDocument: (id: string, fieldKey?: string | null) => Promise<void>;
  onShowDocuments: () => void;
  onUploadClick: () => void;
  masked: boolean;
  /** Reload when the signed-in user changes. */
  ownerKey: string;
}

/** What needs attention across every document, and what the documents add up to. */
export function InsightsScreen({
  onOpenDocument,
  onShowDocuments,
  onUploadClick,
  masked,
  ownerKey,
}: InsightsScreenProps) {
  const [data, setData] = useState<Insights | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    apiFetch<Insights>(`/insights${masked ? '?redact=1' : ''}`)
      .then(d => !cancelled && setData(d))
      .catch(err => !cancelled && setError(err instanceof Error ? err.message : 'Could not load insights.'));
    return () => {
      cancelled = true;
    };
  }, [masked, ownerKey]);

  const open = async (id: string, fieldKey: string | null = null) => {
    setOpening(id);
    setError(null);
    try {
      await onOpenDocument(id, fieldKey);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open the document.');
      setOpening(null);
    }
  };
  const calendar = () =>
    downloadFile(`/deadlines.ics${masked ? '?redact=1' : ''}`, 'doxentra-deadlines.ics').catch(err =>
      setError(err.message),
    );

  const header = (
    <LibraryHeader
      active="insights"
      onSwitch={onShowDocuments}
      description="What needs your attention across every document, and what they add up to."
    />
  );
  const alert = error && (
    <p
      role="alert"
      className="bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-300 p-4 rounded-2xl border border-red-100 dark:border-red-900/60 text-sm"
    >
      {error}
    </p>
  );
  if (!data) {
    return (
      <div className="space-y-8 py-8 max-md:space-y-5 max-md:py-4" data-testid="insights-screen">
        {header}
        {alert || (
          <div role="status" aria-label="Loading insights" className="flex justify-center py-20">
            <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </div>
    );
  }
  if (!data.documentCount) {
    return (
      <div className="space-y-8 py-8 max-md:space-y-5 max-md:py-4" data-testid="insights-screen">
        {header}
        {alert}
        <div className="phone-empty text-center py-20 px-6 bg-surface-container-low rounded-[40px] border border-slate-200 dark:border-slate-700">
          <span
            aria-hidden="true"
            className="material-symbols-outlined text-6xl text-slate-300 dark:text-slate-600 mb-4"
          >
            bar_chart
          </span>
          <p className="text-slate-500 dark:text-slate-400 font-medium mb-5">
            Insights appear here once you upload documents.
          </p>
          <button
            onClick={onUploadClick}
            className="px-5 py-2.5 bg-primary text-on-primary text-sm font-bold rounded-xl hover:opacity-90"
          >
            Upload documents
          </button>
        </div>
      </div>
    );
  }

  const { spend } = data;
  const full = money(spend.currency);
  const short = money(spend.currency, true);
  const coming = data.deadlines.filter(d => d.daysLeft >= 0);
  const past = data.deadlines.filter(d => d.daysLeft < 0).reverse();
  const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const spendNotes = [
    spend.copies ? `${spend.copies} repeated ${spend.copies === 1 ? 'copy' : 'copies'} counted once` : '',
    spend.undated ? `${spend.undated} without a date left out of the months` : '',
    spend.unreadable ? `${spend.unreadable} without a readable total` : '',
    ...spend.otherCurrencies.map(
      o => `${plural(o.count, 'invoice')} in ${o.currency === 'OTHER' ? 'another currency' : o.currency} not included`,
    ),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="space-y-6 py-8 max-md:space-y-4 max-md:py-4" data-testid="insights-screen">
      {header}
      {alert}
      {data.limited && <p className="text-xs text-on-surface-variant">Showing your 1,000 most recent documents.</p>}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <Stat
          label="Documents"
          value={data.documentCount.toLocaleString('en-IN')}
          note={plural(data.pageCount, 'page')}
        />
        <Stat
          label="Need attention"
          value={String(data.reviewQueue.length)}
          note={`${data.review.approved} approved`}
        />
        <Stat
          label="Average confidence"
          value={data.averageConfidence == null ? '—' : percent(data.averageConfidence)}
          note={`${data.confidence.low} low`}
        />
        <Stat
          label="Next 30 days"
          value={String(coming.filter(d => d.status === 'soon').length)}
          note="due or expiring"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 max-md:gap-4">
        <Card title="Needs attention" note="Not yet approved; most serious first" testId="review-queue">
          {data.reviewQueue.length ? (
            <Expandable
              items={data.reviewQueue}
              noun="documents"
              render={d => (
                <li key={d.id}>
                  <button type="button" disabled={opening === d.id} onClick={() => open(d.id)} className={row}>
                    <span
                      aria-hidden="true"
                      className={cn(
                        'material-symbols-outlined shrink-0',
                        d.errors ? 'text-red-500 dark:text-red-300' : 'text-amber-600 dark:text-amber-300',
                      )}
                    >
                      {d.errors ? 'error' : 'warning'}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold truncate">{d.title}</span>
                      <span className="block text-xs text-on-surface-variant truncate">
                        {d.docTypeLabel} · {d.reason}
                      </span>
                    </span>
                    <span aria-hidden="true" className="material-symbols-outlined text-slate-400 shrink-0">
                      arrow_forward
                    </span>
                  </button>
                </li>
              )}
            />
          ) : (
            <p className="text-sm flex items-center gap-2">
              <span aria-hidden="true" className="material-symbols-outlined text-tertiary">
                check_circle
              </span>
              Nothing is waiting for you.
            </p>
          )}
        </Card>

        <Card
          title="Deadlines and expiries"
          note="Read from due dates and validity dates"
          testId="deadlines"
          action={
            coming.length > 0 && (
              <button
                type="button"
                onClick={calendar}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 rounded-full text-[10px] text-primary font-bold uppercase hover:bg-primary/20 transition-colors shrink-0"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-sm">
                  event
                </span>
                Add to calendar
              </button>
            )
          }
        >
          {data.deadlines.length ? (
            <Expandable
              items={[...coming, ...past]}
              noun="dates"
              render={d => (
                <li key={`${d.documentId}-${d.fieldKey}`}>
                  <button
                    type="button"
                    disabled={opening === d.documentId}
                    onClick={() => open(d.documentId, d.fieldKey)}
                    className={row}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold truncate">{d.title}</span>
                      <span className="block text-xs text-on-surface-variant truncate">
                        {d.kind} · {dayName(d.date)}
                      </span>
                    </span>
                    <span
                      className={cn(
                        'text-xs font-bold shrink-0 px-2.5 py-1 rounded-full',
                        d.status === 'soon'
                          ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                          : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300',
                      )}
                    >
                      {inDays(d.daysLeft)}
                    </span>
                  </button>
                </li>
              )}
            />
          ) : (
            <p className="text-sm text-on-surface-variant">No due or expiry dates were found.</p>
          )}
        </Card>

        {spend.invoiceCount > 0 && (
          <>
            <Card
              title={`Invoices: ${full(spend.total)}`}
              note={`${plural(spend.invoiceCount, 'invoice')}${spend.byMonth.length ? ', by invoice month' : ''}`}
              testId="spend"
            >
              {spend.byMonth.length > 0 && (
                <>
                  <ColumnChart
                    label={`Invoice total per month in ${spend.currency}`}
                    format={short}
                    columns={spend.byMonth.map(m => ({
                      key: m.month,
                      tick: monthName(m.month, 'short'),
                      label: monthName(m.month, 'long'),
                      value: m.total,
                      display: full(m.total),
                      note: plural(m.count, 'invoice'),
                    }))}
                  />
                  <DataTable
                    caption="Invoice total per month"
                    columns={['Month', 'Invoices', 'Total']}
                    rows={spend.byMonth.map(m => [monthName(m.month, 'long'), m.count, full(m.total)])}
                  />
                </>
              )}
              {spendNotes && <p className="text-xs text-on-surface-variant mt-3">{spendNotes}</p>}
            </Card>
            <Card title="Largest sellers" note="By invoice total">
              <BarList
                label="Invoice total per seller"
                items={spend.byVendor
                  .slice(0, 6)
                  .map((v, i) => ({
                    key: `${i}`,
                    label: v.name,
                    value: v.total,
                    display: full(v.total),
                    note: plural(v.count, 'invoice'),
                  }))}
              />
              {spend.byVendor.length > 6 && (
                <p className="text-xs text-on-surface-variant mt-3">and {spend.byVendor.length - 6} more</p>
              )}
              <DataTable
                caption="Invoice total per seller"
                columns={['Seller', 'Invoices', 'Total']}
                rows={spend.byVendor.map(v => [v.name, v.count, full(v.total)])}
              />
            </Card>
          </>
        )}

        <Card title="Document types">
          <BarList
            label="Documents per type"
            items={data.byType.map(t => ({ key: t.type, label: t.label, value: t.count, display: String(t.count) }))}
          />
        </Card>
        <Card title="Extraction quality" note="Overall confidence of each document">
          <StateBar
            label="Documents by confidence"
            parts={[
              {
                key: 'high',
                label: 'High',
                value: data.confidence.high,
                color: 'bg-emerald-600',
                icon: 'check_circle',
              },
              { key: 'medium', label: 'Medium', value: data.confidence.medium, color: 'bg-amber-500', icon: 'warning' },
              { key: 'low', label: 'Low', value: data.confidence.low, color: 'bg-red-600', icon: 'error' },
            ]}
          />
          {data.topIssues.length > 0 && (
            <>
              <h4 className="text-sm font-bold mt-7 mb-2">Most common problems</h4>
              <ul className="space-y-2 text-xs">
                {data.topIssues.map(i => (
                  <li key={i.rule} className="flex gap-3 justify-between">
                    <span>{i.description}</span>
                    <strong className="shrink-0 tabular-nums">{plural(i.count, 'document')}</strong>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
