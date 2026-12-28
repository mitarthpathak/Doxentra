import express from 'express';
import { listDocuments } from '../lib/db.js';
import { requireOwner } from '../lib/owner.js';
import { buildInsights, toCalendar } from '../lib/insights.js';
import { toCsvTable, toJsonExport } from '../lib/documentView.js';
import { wantsRedaction } from '../lib/redact.js';

const router = express.Router();
const MAX_DOCS = 1000;

/** GET /api/insights: totals, review queue, deadlines and spend across the owner's documents. */
router.get('/insights', requireOwner, async (req, res) => {
  const docs = await listDocuments(req.owner, MAX_DOCS);
  res.json({
    success: true,
    limited: docs.length === MAX_DOCS,
    ...buildInsights(docs, { redact: wantsRedaction(req.query) }),
  });
});

/** GET /api/deadlines.ics: coming due and expiry dates for any calendar app. */
router.get('/deadlines.ics', requireOwner, async (req, res) => {
  const { deadlines } = buildInsights(await listDocuments(req.owner, MAX_DOCS), { redact: wantsRedaction(req.query) });
  res.set('Content-Type', 'text/calendar; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="doxentra-deadlines.ics"');
  res.send(toCalendar(deadlines));
});

/**
 * GET /api/documents/export?format=csv|json&type=
 * Every document in one file: a CSV with a row per document and a column per
 * field, or the full JSON of each. Registered before /documents/:id.
 */
router.get('/documents/export', requireOwner, async (req, res) => {
  const format = String(req.query.format || 'csv').toLowerCase();
  if (!['csv', 'json'].includes(format))
    return res.status(400).json({ success: false, error: 'Format must be json or csv.' });
  const redact = wantsRedaction(req.query);
  const type = String(req.query.type || '');
  const docs = (await listDocuments(req.owner, MAX_DOCS)).filter(d => !type || d.extraction?.docType === type);
  const name = `doxentra-${type.replace(/\W/g, '') || 'documents'}${redact ? '-redacted' : ''}`;
  res.set('Content-Disposition', `attachment; filename="${name}.${format}"`);
  if (format === 'json')
    return res.json({ exportedAt: new Date().toISOString(), documents: docs.map(d => toJsonExport(d, { redact })) });
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.send(toCsvTable(docs, { redact }));
});

export default router;
