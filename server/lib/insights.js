/**
 * What a whole workspace adds up to: document mix, confidence, the documents
 * that need a person, recurring problems, coming deadlines and invoice spend.
 * Pure functions over stored records; nothing is sent to an AI model.
 */
import { BANDS } from './confidence.js';
import { toDocumentSummary } from './documentView.js';
import { applyFieldPolicy } from './fieldPolicy.js';
import { compactId, parseAmount, parseDate } from './normalize.js';
import { nameKey, RULES } from './validate.js';
import { maskerFor } from './redact.js';

const RULE_BY_ID = new Map(RULES.map(r => [r.id, r]));
const DEADLINES = {
  due_date: 'Payment due',
  deadline_date: 'Deadline',
  valid_until: 'Valid until',
  expiry_date: 'Expires',
};
const DAY_MS = 86_400_000;
const SOON_DAYS = 30;
const MONTHS_SHOWN = 12;
const extractionOf = doc => applyFieldPolicy(doc.extraction || {});
const fieldOf = (x, key) => (x.fields || []).find(f => f.key === key && f.value != null);
const dateOf = f => (f ? parseDate(f.normalizedValue ?? f.value) : null);
const titleOf = doc => doc.extraction?.title || doc.filename;

/** Calendar date in India, where the documents and their deadlines are. */
export const todayIn = (now = new Date(), timeZone = 'Asia/Kolkata') =>
  new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);

/** Every dated obligation in the documents, earliest first. */
export function listDeadlines(docs, now = new Date()) {
  const today = Date.parse(todayIn(now));
  return docs
    .flatMap(doc =>
      Object.entries(DEADLINES).flatMap(([key, kind]) => {
        const field = fieldOf(extractionOf(doc), key);
        const date = dateOf(field);
        if (!date || Number.isNaN(Date.parse(date))) return [];
        const daysLeft = Math.round((Date.parse(date) - today) / DAY_MS);
        return [
          {
            documentId: String(doc._id),
            filename: doc.filename,
            title: titleOf(doc),
            docType: doc.extraction.docType,
            fieldKey: key,
            kind,
            date,
            daysLeft,
            status: daysLeft < 0 ? 'past' : daysLeft <= SOON_DAYS ? 'soon' : 'later',
          },
        ];
      }),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

function currencyOf(x) {
  const named = String(fieldOf(x, 'currency')?.value || '').toUpperCase();
  if (/^[A-Z]{3}$/.test(named)) return named;
  const total = String(fieldOf(x, 'total_amount')?.value || '');
  return /\$|USD/i.test(total)
    ? 'USD'
    : /€|EUR/i.test(total)
      ? 'EUR'
      : /£|GBP/i.test(total)
        ? 'GBP'
        : named === 'OTHER'
          ? 'OTHER'
          : 'INR';
}

const monthsEnding = last =>
  Array.from({ length: MONTHS_SHOWN }, (_, i) => {
    const [y, m] = last.split('-').map(Number);
    return new Date(Date.UTC(y, m - MONTHS_SHOWN + i, 1)).toISOString().slice(0, 7);
  });

/**
 * Invoice totals in the currency most invoices use. Other currencies are
 * counted but never added in, and a re-uploaded or corrected copy of the same
 * invoice (same number, same seller) counts once, with its latest total.
 */
export function invoiceSpend(docs) {
  const invoices = new Map();
  let copies = 0;
  let unreadable = 0;
  const oldestFirst = docs
    .filter(d => d.extraction?.docType === 'invoice')
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  // A seller whose GSTIN was read on some invoices only is still one seller.
  const gstinByName = new Map();
  for (const doc of oldestFirst) {
    const [name, gstin] = ['seller_name', 'seller_gstin'].map(key => fieldOf(doc.extraction, key)?.value);
    if (name && gstin) gstinByName.set(nameKey(name), compactId(gstin));
  }
  for (const doc of oldestFirst) {
    const x = extractionOf(doc);
    const total = fieldOf(x, 'total_amount');
    const amount = total ? parseAmount(total.normalizedValue ?? total.value) : null;
    if (amount == null) {
      unreadable++;
      continue;
    }
    const number = fieldOf(x, 'invoice_number')?.value;
    const seller = fieldOf(x, 'seller_name')?.value;
    const gstin = fieldOf(x, 'seller_gstin')?.value;
    const sellerKey = gstin ? compactId(gstin) : seller ? gstinByName.get(nameKey(seller)) || nameKey(seller) : null;
    const key = number && sellerKey ? `${compactId(number)}|${sellerKey}` : `id:${doc._id}`;
    if (invoices.has(key)) copies++;
    invoices.set(key, {
      documentId: String(doc._id),
      amount,
      currency: currencyOf(x),
      date: dateOf(fieldOf(x, 'invoice_date')),
      seller: seller || 'Unknown seller',
      sellerKey: sellerKey || 'unknown',
    });
  }
  const all = [...invoices.values()];
  if (!all.length)
    return {
      currency: 'INR',
      total: 0,
      invoiceCount: 0,
      copies,
      unreadable,
      undated: 0,
      otherCurrencies: [],
      byMonth: [],
      byVendor: [],
    };
  const perCurrency = new Map();
  for (const i of all) perCurrency.set(i.currency, (perCurrency.get(i.currency) || 0) + 1);
  const [[currency], ...others] = [...perCurrency].sort((a, b) => b[1] - a[1]);
  const counted = all.filter(i => i.currency === currency);
  const sum = list => Math.round(list.reduce((n, i) => n + i.amount, 0) * 100) / 100;
  const dated = counted.filter(i => i.date);
  const lastMonth = dated
    .map(i => i.date.slice(0, 7))
    .sort()
    .at(-1);
  const vendors = new Map();
  for (const i of counted) vendors.set(i.sellerKey, [...(vendors.get(i.sellerKey) || []), i]);
  return {
    currency,
    total: sum(counted),
    invoiceCount: counted.length,
    copies,
    unreadable,
    undated: counted.length - dated.length,
    otherCurrencies: others.map(([code, count]) => ({ currency: code, count })),
    byMonth: lastMonth
      ? monthsEnding(lastMonth).map(month => {
          const list = dated.filter(i => i.date.startsWith(month));
          return { month, total: sum(list), count: list.length };
        })
      : [],
    byVendor: [...vendors.values()]
      .map(list => ({ name: list.at(-1).seller, total: sum(list), count: list.length }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)),
  };
}

function reviewReason({ issueCounts: c, overallConfidence: score }) {
  if (c.error) return `${c.error} ${c.error === 1 ? 'error' : 'errors'} to resolve`;
  if (score != null && score < BANDS.medium) return `Low confidence (${Math.round(score * 100)}%)`;
  return c.warning ? `${c.warning} ${c.warning === 1 ? 'warning' : 'warnings'} to check` : null;
}

export function buildInsights(docs, { now = new Date(), redact = false } = {}) {
  const mask = redact ? maskerFor(docs) : { text: s => s, filename: s => s };
  const label = item => ({ ...item, title: mask.text(item.title), filename: mask.filename(item.filename) });
  const summaries = docs.map(toDocumentSummary);
  const scores = summaries.map(s => s.overallConfidence).filter(s => s != null);
  const open = summaries.filter(s => s.reviewStatus !== 'approved');

  const types = new Map();
  for (const s of summaries) {
    const t = types.get(s.docType) || { type: s.docType, label: s.docTypeLabel || s.docType, count: 0 };
    types.set(s.docType, { ...t, count: t.count + 1 });
  }
  const rules = new Map();
  for (const doc of docs) {
    // Count documents, not occurrences: one bad table should not top the list.
    for (const id of new Set(
      (extractionOf(doc).issues || [])
        .filter(i => i.severity !== 'info')
        .map(i => i.rule)
        .filter(Boolean),
    )) {
      rules.set(id, [...(rules.get(id) || []), String(doc._id)]);
    }
  }
  const spend = invoiceSpend(docs);
  return {
    generatedAt: now.toISOString(),
    documentCount: docs.length,
    pageCount: summaries.reduce((n, s) => n + (s.pageCount || 0), 0),
    averageConfidence: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
    review: {
      approved: docs.length - open.length,
      inReview: open.filter(s => s.reviewStatus === 'in_review').length,
      open: open.length,
    },
    confidence: {
      high: scores.filter(s => s >= BANDS.high).length,
      medium: scores.filter(s => s >= BANDS.medium && s < BANDS.high).length,
      low: scores.filter(s => s < BANDS.medium).length,
    },
    byType: [...types.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    reviewQueue: open
      .map(s => ({
        id: s.id,
        title: s.title || s.filename,
        filename: s.filename,
        docTypeLabel: s.docTypeLabel,
        overallConfidence: s.overallConfidence,
        errors: s.issueCounts.error,
        warnings: s.issueCounts.warning,
        reason: reviewReason(s),
      }))
      .filter(s => s.reason)
      .sort(
        (a, b) =>
          b.errors - a.errors || (a.overallConfidence ?? 0) - (b.overallConfidence ?? 0) || b.warnings - a.warnings,
      )
      .map(label),
    topIssues: [...rules]
      .map(([rule, documentIds]) => ({
        rule,
        severity: RULE_BY_ID.get(rule)?.severity || 'warning',
        description: RULE_BY_ID.get(rule)?.description || rule,
        count: documentIds.length,
        documentIds,
      }))
      .sort((a, b) => b.count - a.count || a.rule.localeCompare(b.rule))
      .slice(0, 6),
    deadlines: listDeadlines(docs, now).map(label),
    spend: { ...spend, byVendor: spend.byVendor.map(v => ({ ...v, name: mask.text(v.name) })) },
  };
}

// ─── Calendar file (RFC 5545) ───────────────────────────────────────
const icsText = s =>
  String(s)
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/([;,])/g, '\\$1');
/** Lines may be at most 75 bytes; a Hindi title must not be cut inside a character. */
function foldLine(line) {
  const out = [];
  let current = '';
  let size = 0;
  for (const char of line) {
    const bytes = Buffer.byteLength(char);
    if (size + bytes > 73) {
      out.push(current);
      current = ' ';
      size = 1;
    }
    current += char;
    size += bytes;
  }
  return [...out, current].join('\r\n');
}

/** All-day events for deadlines that have not passed, each with a reminder three days before. */
export function toCalendar(deadlines, now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, '');
  const day = iso => iso.replace(/-/g, '');
  const events = deadlines
    .filter(d => d.daysLeft >= 0)
    .flatMap(d => [
      'BEGIN:VEVENT',
      `UID:${d.documentId}-${d.fieldKey}@doxentra`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day(d.date)}`,
      `DTEND;VALUE=DATE:${day(new Date(Date.parse(d.date) + DAY_MS).toISOString().slice(0, 10))}`,
      `SUMMARY:${icsText(`${d.kind}: ${d.title}`)}`,
      `DESCRIPTION:${icsText(`From ${d.filename} in Doxentra.`)}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${icsText(`${d.kind}: ${d.title}`)}`,
      'TRIGGER:-P3D',
      'END:VALARM',
      'END:VEVENT',
    ]);
  return (
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Doxentra//Deadlines//EN',
      'CALSCALE:GREGORIAN',
      'X-WR-CALNAME:Doxentra deadlines',
      ...events,
      'END:VCALENDAR',
    ]
      .map(foldLine)
      .join('\r\n') + '\r\n'
  );
}
