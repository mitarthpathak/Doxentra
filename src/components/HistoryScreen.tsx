import { useState, useEffect, useMemo } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { apiFetch, DOC_TYPE_OPTIONS, downloadFile } from '../lib/api';
import { ConfidenceChip } from './DocumentScreen';
import { LibraryHeader } from './LibraryHeader';
import { ScoreRing } from './ScoreRing';
import { usePhone } from '../lib/phone';
import type { DocumentSummary, SavedGraph, User } from '../types';

const categoryColors: Record<string, { bg: string; text: string; border: string }> = {
  'Computer Science': { bg: 'bg-primary/10', text: 'text-primary', border: 'border-primary/20' },
  Mathematics: { bg: 'bg-secondary/10', text: 'text-secondary', border: 'border-secondary/20' },
  Physics: { bg: 'bg-tertiary/10', text: 'text-tertiary', border: 'border-tertiary/20' },
  default: {
    bg: 'bg-slate-100 dark:bg-slate-700',
    text: 'text-slate-600 dark:text-slate-300',
    border: 'border-slate-200 dark:border-slate-600',
  },
};
const getCategoryStyle = (cat: string) => categoryColors[cat] || categoryColors.default;

const PAGE_SIZE = 30;
const day = (date?: string) =>
  date ? new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';

/** A library card on a phone: one compact row, so the list can be scanned with a thumb. */
function PhoneCard({
  lead,
  title,
  subtitle,
  facts,
  deleting,
  deleteLabel,
  onDelete,
}: {
  lead: ReactNode;
  title: string;
  subtitle: string;
  facts: ReactNode;
  deleting: boolean;
  deleteLabel: string;
  onDelete: (e: MouseEvent) => void;
}) {
  return (
    <div className="flex items-center gap-3.5">
      {lead}
      <div className="flex-1 min-w-0">
        <h4 className="text-[15px] leading-snug font-bold line-clamp-2 break-words">{title}</h4>
        <p className="text-xs text-on-surface-variant truncate mt-0.5">{subtitle}</p>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1.5 text-xs font-medium text-on-surface-variant">
          {facts}
        </div>
      </div>
      <button
        type="button"
        onClick={onDelete}
        disabled={deleting}
        aria-label={deleteLabel}
        className="shrink-0 w-11 h-11 -mr-2 rounded-full flex items-center justify-center text-slate-400 active:bg-red-500/10 active:text-red-500 disabled:opacity-40"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-xl">
          delete
        </span>
      </button>
    </div>
  );
}

interface HistoryScreenProps {
  onLoadGraph: (graph: SavedGraph) => void;
  onOpenDocument: (id: string) => Promise<void>;
  onSearchClick: () => void;
  user: User | null;
  onSignInClick: () => void;
  onShowInsights: () => void;
  onManageData: () => void;
  onDocumentDeleted: (id: string) => void;
  masked: boolean;
}

export function HistoryScreen({
  onLoadGraph,
  onOpenDocument,
  onSearchClick,
  user,
  onSignInClick,
  onShowInsights,
  onManageData,
  onDocumentDeleted,
  masked,
}: HistoryScreenProps) {
  const phone = usePhone();
  const [graphs, setGraphs] = useState<SavedGraph[]>([]);
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [type, setType] = useState('');
  const [openOnly, setOpenOnly] = useState(false);
  const [shown, setShown] = useState(PAGE_SIZE);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([
      apiFetch<{ graphs: SavedGraph[] }>('/graphs'),
      apiFetch<{ documents: DocumentSummary[] }>('/documents'),
    ])
      .then(([g, d]) => {
        if (cancelled) return;
        setGraphs(g.graphs);
        setDocuments(d.documents);
      })
      .catch(err => !cancelled && setError(err.message || 'Failed to fetch saved graphs'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const visible = useMemo(() => {
    const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
    return documents.filter(
      d =>
        (!type || d.docType === type) &&
        (!openOnly || d.reviewStatus !== 'approved') &&
        words.every(w => `${d.title} ${d.filename} ${d.docTypeLabel}`.toLowerCase().includes(w)),
    );
  }, [documents, filter, type, openOnly]);
  useEffect(() => setShown(PAGE_SIZE), [filter, type, openOnly]);

  const exportAll = async (format: 'csv' | 'json') => {
    setExporting(true);
    setError(null);
    try {
      const params = new URLSearchParams({ format, ...(type ? { type } : {}), ...(masked ? { redact: '1' } : {}) });
      await downloadFile(
        `/documents/export?${params}`,
        `doxentra-${type || 'documents'}${masked ? '-redacted' : ''}.${format}`,
      );
    } catch (err: any) {
      setError(err.message || 'Could not export the documents.');
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!window.confirm('Delete this saved map?')) return;
    setDeletingId(id);
    try {
      await apiFetch(`/graphs/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setGraphs(prev => prev.filter(g => g._id !== id));
    } catch (err: any) {
      setError(err.message || 'Could not delete the map.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteDocument = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!window.confirm('Delete this document and its extracted information?')) return;
    setDeletingId(id);
    try {
      await apiFetch(`/documents/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setDocuments(prev => prev.filter(d => d.id !== id));
      // A document with a concept map is one record: remove its map too.
      setGraphs(prev => prev.filter(g => g._id !== id));
      onDocumentDeleted(id);
    } catch (err: any) {
      setError(err.message || 'Could not delete the document.');
    } finally {
      setDeletingId(null);
    }
  };

  const openDocument = async (id: string) => {
    setOpeningId(id);
    try {
      await onOpenDocument(id);
    } catch (err: any) {
      setError(err.message || 'Could not open the document.');
      setOpeningId(null);
    }
  };

  // Saved concept maps (unchanged cards).
  const renderGraphs = () => (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-md:gap-2.5">
      <AnimatePresence>
        {graphs.map((item, idx) => {
          const catStyle = getCategoryStyle(item.metadata?.category || '');
          const id = item._id as string;
          return (
            <motion.div
              key={id}
              layout
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.15 } }}
              transition={{ delay: Math.min(idx, 10) * 0.05 }}
              whileHover={{ y: -5 }}
              className="bg-white dark:bg-slate-800 phone-panel rounded-3xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-lg transition-shadow cursor-pointer group overflow-hidden relative"
              role="button"
              tabIndex={0}
              aria-label={`Open concept map ${item.metadata?.title || item.filename || ''}`}
              onKeyDown={e =>
                e.target === e.currentTarget &&
                (e.key === 'Enter' || e.key === ' ') &&
                (e.preventDefault(), onLoadGraph(item))
              }
              onClick={() => onLoadGraph(item)}
              data-testid="history-card"
            >
              {phone ? (
                <PhoneCard
                  lead={
                    <span
                      aria-hidden="true"
                      className="shrink-0 w-[3.25rem] h-[3.25rem] rounded-2xl bg-gradient-to-br from-violet-500 to-cyan-600 text-white flex items-center justify-center"
                    >
                      <span className="material-symbols-outlined">account_tree</span>
                    </span>
                  }
                  title={item.metadata?.title || 'Untitled Graph'}
                  subtitle={[item.filename || 'Untitled.pdf', day(item.createdAt)].filter(Boolean).join(' · ')}
                  facts={
                    <>
                      <span>{item.graph?.nodes?.length || 0} concepts</span>
                      <span>{item.graph?.edges?.length || 0} links</span>
                      {item.fallbackUsed && <span className="text-amber-700 dark:text-amber-300">Basic map</span>}
                    </>
                  }
                  deleting={deletingId === id}
                  deleteLabel="Delete saved map"
                  onDelete={e => handleDelete(e, id)}
                />
              ) : (
                <>
                  <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-primary via-secondary to-tertiary opacity-0 group-hover:opacity-100 transition-opacity" />

                  <div className="flex justify-between items-start mb-5">
                    <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-on-primary transition-colors">
                      <span className="material-symbols-outlined">picture_as_pdf</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                        {item.createdAt
                          ? new Date(item.createdAt).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })
                          : ''}
                      </span>
                      <button
                        onClick={e => handleDelete(e, id)}
                        disabled={deletingId === id}
                        aria-label="Delete saved map"
                        className="w-10 h-10 lg:w-8 lg:h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                      >
                        <span className="material-symbols-outlined text-lg">delete</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 mb-2">
                    <span className="material-symbols-outlined text-primary text-sm">description</span>
                    <p className="text-[11px] font-bold text-primary truncate">{item.filename || 'Untitled.pdf'}</p>
                  </div>

                  <h4 className="text-lg font-bold mb-2 group-hover:text-primary transition-colors max-lg:line-clamp-2 max-lg:break-words lg:truncate">
                    {item.metadata?.title || 'Untitled Graph'}
                  </h4>

                  <p className="text-xs text-on-surface-variant line-clamp-3 mb-5 min-h-[42px]">
                    {item.metadata?.description || 'Knowledge network generated from the uploaded document.'}
                  </p>

                  <div className="flex flex-wrap gap-2 mb-5">
                    {item.metadata?.category && (
                      <span
                        className={cn(
                          'px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border',
                          catStyle.bg,
                          catStyle.text,
                          catStyle.border,
                        )}
                      >
                        {item.metadata.category}
                      </span>
                    )}
                    {item.metadata?.complexity ? (
                      <span className="px-3 py-1 bg-slate-100 dark:bg-slate-700 rounded-full text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest border border-slate-200 dark:border-slate-600">
                        Level {item.metadata.complexity}
                      </span>
                    ) : null}
                    {item.fallbackUsed && (
                      <span className="px-3 py-1 bg-amber-50 dark:bg-amber-950/40 rounded-full text-[9px] font-black text-amber-600 dark:text-amber-300 uppercase tracking-widest border border-amber-100 dark:border-amber-900/60">
                        Basic map
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 md:gap-0 pt-4 border-t border-slate-50">
                    <div className="flex max-md:flex-wrap gap-2">
                      <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-700 rounded-lg text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase flex items-center gap-1">
                        <span className="material-symbols-outlined text-[10px]">hub</span>
                        {item.graph?.nodes?.length || 0} Nodes
                      </span>
                      <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-700 rounded-lg text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase flex items-center gap-1">
                        <span className="material-symbols-outlined text-[10px]">link</span>
                        {item.graph?.edges?.length || 0} Edges
                      </span>
                    </div>
                    <span className="material-symbols-outlined text-slate-300 group-hover:text-primary group-hover:translate-x-1 transition-all">
                      arrow_forward
                    </span>
                  </div>
                </>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );

  return (
    <div className="space-y-10 py-8 max-md:space-y-6 max-md:py-4">
      <LibraryHeader
        active="history"
        onSwitch={onShowInsights}
        description="Every document you upload and every concept map built from it is kept here. Open a card to continue where you left off."
      >
        {!user && (
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-3">
            These documents belong to this browser.{' '}
            <button onClick={onSignInClick} className="text-primary font-bold hover:underline">
              Sign in
            </button>{' '}
            to keep them in your account, or{' '}
            <button onClick={onManageData} className="text-primary font-bold hover:underline">
              manage this data
            </button>
            .
          </p>
        )}
      </LibraryHeader>

      {error && (
        <div
          role="alert"
          className="bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-300 p-4 rounded-2xl border border-red-100 dark:border-red-900/60 text-sm text-center"
        >
          {error}
        </div>
      )}
      {loading ? (
        <div className="flex justify-center py-20">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
        </div>
      ) : documents.length > 0 || graphs.length > 0 ? (
        <div className="space-y-12 max-md:space-y-8">
          {documents.length > 0 && (
            <section className="space-y-6 max-md:space-y-3" aria-label="Extracted documents">
              <div className="flex justify-between items-end max-md:items-center gap-4">
                <h3 className="text-3xl max-md:text-xl font-headline font-bold">Extracted Documents</h3>
                <button
                  onClick={onSearchClick}
                  className="flex items-center gap-2 px-3 py-1.5 bg-tertiary/10 rounded-full text-[10px] text-tertiary font-bold uppercase hover:bg-tertiary/20 transition-colors shrink-0"
                >
                  <span className="material-symbols-outlined text-sm">search</span>
                  Search
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2" data-testid="library-filters">
                <input
                  type="search"
                  value={filter}
                  onChange={e => setFilter(e.target.value)}
                  placeholder="Filter by title or file name"
                  aria-label="Filter documents"
                  className="flex-1 min-w-48 max-md:basis-full max-md:py-3 max-md:rounded-2xl px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-base sm:text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                />
                <div className="no-scrollbar flex gap-2 max-md:w-[calc(100%+2rem)] max-md:-mx-4 max-md:px-4 max-md:overflow-x-auto max-md:*:shrink-0 md:contents">
                  <select
                    value={type}
                    onChange={e => setType(e.target.value)}
                    aria-label="Document type"
                    className="px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  >
                    <option value="">All types</option>
                    {DOC_TYPE_OPTIONS.filter(o => documents.some(d => d.docType === o.id)).map(o => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-pressed={openOnly}
                    onClick={() => setOpenOnly(v => !v)}
                    className={cn(
                      'px-4 py-2.5 rounded-xl text-xs font-bold border transition-colors',
                      openOnly
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-primary/40',
                    )}
                  >
                    Not approved
                  </button>
                  <span
                    className="flex gap-2 sm:ml-auto"
                    role="group"
                    aria-label={`Export ${type ? 'these' : 'all'} documents`}
                  >
                    {(['csv', 'json'] as const).map(format => (
                      <button
                        key={format}
                        type="button"
                        disabled={exporting}
                        onClick={() => exportAll(format)}
                        title={
                          format === 'csv'
                            ? 'One row per document, one column per field'
                            : 'The full extraction of every document'
                        }
                        className="flex items-center gap-1.5 px-3 py-2.5 bg-primary/10 rounded-xl text-xs text-primary font-bold hover:bg-primary/20 disabled:opacity-50 transition-colors"
                      >
                        <span aria-hidden="true" className="material-symbols-outlined text-sm">
                          download
                        </span>
                        All as {format.toUpperCase()}
                      </button>
                    ))}
                  </span>
                </div>
              </div>
              {visible.length === 0 && (
                <p role="status" className="text-sm text-on-surface-variant py-8 text-center">
                  No documents match these filters.
                </p>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-md:gap-2.5">
                <AnimatePresence>
                  {visible.slice(0, shown).map((doc, idx) => (
                    <motion.div
                      key={doc.id}
                      layout
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.15 } }}
                      transition={{ delay: Math.min(idx, 10) * 0.05 }}
                      whileHover={{ y: -5 }}
                      role="button"
                      tabIndex={0}
                      aria-label={`Open ${doc.title || doc.filename}`}
                      onKeyDown={e =>
                        e.target === e.currentTarget &&
                        (e.key === 'Enter' || e.key === ' ') &&
                        (e.preventDefault(), openDocument(doc.id))
                      }
                      className="bg-white dark:bg-slate-800 phone-panel rounded-3xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-lg transition-shadow cursor-pointer group overflow-hidden relative"
                      onClick={() => openDocument(doc.id)}
                      data-testid="document-card"
                    >
                      {phone ? (
                        <PhoneCard
                          lead={<ScoreRing value={doc.overallConfidence} className="w-[3.25rem] h-[3.25rem]" />}
                          title={doc.title || doc.docTypeLabel}
                          subtitle={
                            openingId === doc.id
                              ? 'Opening…'
                              : [doc.docTypeLabel, day(doc.createdAt)].filter(Boolean).join(' · ')
                          }
                          facts={
                            <>
                              <span>{doc.fieldCount} fields</span>
                              <span
                                className={cn(
                                  'flex items-center gap-1',
                                  doc.issueCounts.error
                                    ? 'text-red-600 dark:text-red-300'
                                    : doc.issueCounts.warning
                                      ? 'text-amber-700 dark:text-amber-300'
                                      : 'text-tertiary',
                                )}
                              >
                                <span aria-hidden="true" className="material-symbols-outlined text-sm">
                                  {doc.issueCounts.error
                                    ? 'error'
                                    : doc.issueCounts.warning
                                      ? 'warning'
                                      : 'check_circle'}
                                </span>
                                {doc.issueCounts.total
                                  ? `${doc.issueCounts.total} ${doc.issueCounts.total === 1 ? 'issue' : 'issues'}`
                                  : 'No issues'}
                              </span>
                            </>
                          }
                          deleting={deletingId === doc.id}
                          deleteLabel="Delete saved document"
                          onDelete={e => handleDeleteDocument(e, doc.id)}
                        />
                      ) : (
                        <>
                          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-primary via-secondary to-tertiary opacity-0 group-hover:opacity-100 transition-opacity" />

                          <div className="flex justify-between items-start mb-5">
                            <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-on-primary transition-colors">
                              <span className="material-symbols-outlined">
                                {doc.mimeType?.startsWith('image/') ? 'image' : 'plagiarism'}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                {doc.createdAt
                                  ? new Date(doc.createdAt).toLocaleDateString('en-IN', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric',
                                    })
                                  : ''}
                              </span>
                              <button
                                onClick={e => handleDeleteDocument(e, doc.id)}
                                disabled={deletingId === doc.id}
                                aria-label="Delete saved document"
                                className="w-10 h-10 lg:w-8 lg:h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                              >
                                <span className="material-symbols-outlined text-lg">delete</span>
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 mb-2">
                            <span className="material-symbols-outlined text-primary text-sm">description</span>
                            <p className="text-[11px] font-bold text-primary truncate">{doc.filename}</p>
                          </div>

                          <h4 className="text-lg font-bold mb-2 group-hover:text-primary transition-colors max-lg:line-clamp-2 max-lg:break-words lg:truncate">
                            {doc.title || doc.docTypeLabel}
                          </h4>

                          <p className="text-xs text-on-surface-variant line-clamp-3 mb-5 min-h-[42px]">
                            {doc.summary}
                          </p>

                          <div className="flex flex-wrap gap-2 mb-5">
                            <span className="px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border bg-primary/10 text-primary border-primary/20">
                              {doc.docTypeLabel}
                            </span>
                            <ConfidenceChip value={doc.overallConfidence} className="px-3 py-1" />
                            {doc.ocrUsed && (
                              <span className="px-3 py-1 bg-secondary/10 rounded-full text-[9px] font-black text-secondary uppercase tracking-widest border border-secondary/20">
                                OCR
                              </span>
                            )}
                            {doc.fallbackUsed && (
                              <span className="px-3 py-1 bg-amber-50 dark:bg-amber-950/40 rounded-full text-[9px] font-black text-amber-600 dark:text-amber-300 uppercase tracking-widest border border-amber-100 dark:border-amber-900/60">
                                Basic extraction
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 md:gap-0 pt-4 border-t border-slate-50">
                            <div className="flex max-md:flex-wrap gap-2">
                              <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-700 rounded-lg text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase flex items-center gap-1">
                                <span className="material-symbols-outlined text-[10px]">list_alt</span>
                                {doc.fieldCount} Fields
                              </span>
                              <span
                                className={cn(
                                  'px-2.5 py-1 rounded-lg text-[9px] font-bold uppercase flex items-center gap-1',
                                  doc.issueCounts.error
                                    ? 'bg-red-50 dark:bg-red-950/40 text-red-500 dark:text-red-300'
                                    : doc.issueCounts.warning
                                      ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-300'
                                      : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400',
                                )}
                                title={`${doc.issueCounts.error} errors, ${doc.issueCounts.warning} warnings`}
                              >
                                <span className="material-symbols-outlined text-[10px]">
                                  {doc.issueCounts.error
                                    ? 'error'
                                    : doc.issueCounts.warning
                                      ? 'warning'
                                      : 'check_circle'}
                                </span>
                                {doc.issueCounts.total} {doc.issueCounts.total === 1 ? 'Issue' : 'Issues'}
                              </span>
                            </div>
                            <span
                              className="material-symbols-outlined text-slate-300 group-hover:text-primary group-hover:translate-x-1 transition-all"
                              aria-hidden="true"
                            >
                              {openingId === doc.id ? 'hourglass_top' : 'arrow_forward'}
                            </span>
                          </div>
                        </>
                      )}
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
              {visible.length > shown && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setShown(n => n + PAGE_SIZE)}
                    className="px-5 py-2.5 bg-primary/10 text-primary rounded-full text-xs font-bold hover:bg-primary/20"
                  >
                    Show more ({visible.length - shown} left)
                  </button>
                </div>
              )}
            </section>
          )}
          {graphs.length > 0 &&
            (documents.length > 0 ? (
              <section className="space-y-6 max-md:space-y-3" aria-label="Knowledge graphs">
                <h3 className="text-3xl max-md:text-xl font-headline font-bold">Knowledge Graphs</h3>
                {renderGraphs()}
              </section>
            ) : (
              renderGraphs()
            ))}
        </div>
      ) : (
        <div className="phone-empty text-center py-20 px-6 md:px-0 bg-surface-container-low rounded-[40px] border border-slate-200 dark:border-slate-700">
          <span className="material-symbols-outlined text-6xl text-slate-300 mb-4 block">folder_open</span>
          <p className="text-slate-500 font-medium">Nothing saved yet. Upload a document to start your library.</p>
        </div>
      )}
    </div>
  );
}
