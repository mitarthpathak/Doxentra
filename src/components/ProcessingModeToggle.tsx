import { getProcessingMode, switchProcessingMode, useProcessingBusy } from '../lib/processingMode';
export function ProcessingModeToggle({ compact = false }: { compact?: boolean }) {
  const privacy = getProcessingMode() === 'privacy';
  const busy = useProcessingBusy();
  const description = privacy
    ? 'Local English OCR, field extraction and validation on this server. Document processing does not use cloud AI.'
    : 'Full multi-modal intelligence, knowledge graph, and AI reasoning.';
  return (
    <div
      className={
        compact
          ? ''
          : 'rounded-2xl max-md:rounded-[26px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-2'
      }
      data-testid="processing-mode"
    >
      {!compact && <p className="text-xs font-bold text-slate-500">Processing Mode</p>}
      <button
        type="button"
        role="switch"
        aria-checked={privacy}
        aria-label="Air-Gapped / High-Privacy Mode"
        disabled={busy}
        onClick={switchProcessingMode}
        title={busy ? 'Finish the current upload before switching modes.' : description}
        className={`flex items-center gap-2 rounded-full px-3 py-2 text-xs font-bold disabled:opacity-50 ${privacy ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200' : 'bg-cyan-50 dark:bg-cyan-950/30 text-cyan-800 dark:text-cyan-200'}`}
      >
        <span className={`relative w-8 h-5 shrink-0 rounded-full ${privacy ? 'bg-emerald-600' : 'bg-slate-300'}`}>
          <span
            className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white dark:bg-slate-800 shadow transition-transform ${privacy ? 'translate-x-3' : 'translate-x-0'}`}
          />
        </span>
        {compact ? (
          <span className="max-[389px]:hidden whitespace-nowrap">{privacy ? 'Privacy' : 'Deep AI'}</span>
        ) : privacy ? (
          'Air-Gapped / High-Privacy Mode'
        ) : (
          'Deep Intelligence Mode'
        )}
      </button>
      {!compact && (
        <>
          <p className="text-xs text-slate-600 dark:text-slate-300">{description}</p>
          {privacy && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              PDFs, scans and photos · separate server-memory workspace · cleared on server restart. Privacy controls
              support DPDP/GDPR obligations; compliance depends on deployment and data handling.
            </p>
          )}
        </>
      )}
    </div>
  );
}
