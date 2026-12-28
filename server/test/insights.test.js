import test from 'node:test';
import assert from 'node:assert/strict';

process.env.MONGO_URI = '';
process.env.GEMINI_API_KEY = '';
process.env.VERCEL = '1';

const { buildInsights, invoiceSpend, listDeadlines, toCalendar, todayIn } = await import('../lib/insights.js');
const { saveGraph } = await import('../lib/db.js');
const { default: app } = await import('../index.js');
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api`;
test.after(() => server.close());

let n = 0;
const doc = (docType, values, extra = {}) => ({
  _id: `d${++n}`,
  filename: `${docType}-${n}.pdf`,
  createdAt: new Date(Date.UTC(2026, 0, n)),
  source: 'ai',
  extraction: {
    docType,
    docTypeLabel: docType,
    title: extra.title || `${docType} ${n}`,
    pageCount: 1,
    overallConfidence: extra.confidence ?? 0.9,
    issues: extra.issues || [],
    entities: [],
    tables: [],
    review: extra.review,
    fields: Object.entries(values).map(([key, value]) => ({ key, label: key, value, confidence: 0.9, page: 1 })),
  },
});
const invoice = (number, seller, total, date, extra) =>
  doc('invoice', { invoice_number: number, seller_name: seller, total_amount: total, invoice_date: date, ...extra });
const now = new Date('2026-06-15T06:00:00Z');

test('spend counts a corrected copy once and never mixes currencies', () => {
  const spend = invoiceSpend([
    invoice('A-1', 'Example Traders', 'Rs. 1,000.00', '05/01/2026'),
    invoice('A-1', 'EXAMPLE TRADERS', 'Rs. 1,200.00', '05/01/2026'), // corrected copy
    invoice('A-2', 'Example Traders', 'Rs. 300', '10/03/2026', { seller_gstin: '27AAPFU0939F1ZV' }), // GSTIN read here only
    invoice('B-1', 'Other Ltd', 'Rs. 5,000', null),
    invoice('US-1', 'Foreign Inc', '$900', '10/03/2026'),
    invoice('C-1', 'Unreadable', 'see annexure', '10/03/2026'),
  ]);
  assert.equal(spend.currency, 'INR');
  assert.equal(spend.total, 6500);
  assert.deepEqual([spend.invoiceCount, spend.copies, spend.unreadable, spend.undated], [3, 1, 1, 1]);
  assert.deepEqual(spend.otherCurrencies, [{ currency: 'USD', count: 1 }]);
  assert.deepEqual(
    spend.byVendor.map(v => [v.name, v.total]),
    [
      ['Other Ltd', 5000],
      ['Example Traders', 1500],
    ],
  );
  assert.equal(spend.byMonth.length, 12);
  assert.deepEqual(
    spend.byMonth.slice(-3).map(m => [m.month, m.total]),
    [
      ['2026-01', 1200],
      ['2026-02', 0],
      ['2026-03', 300],
    ],
  );
  assert.equal(spend.byMonth[0].month, '2025-04');
});

test('deadlines are sorted and classified by the date in India', () => {
  const docs = [
    doc('certificate', { valid_until: '15/06/2026' }),
    doc('invoice', { due_date: '14/06/2026' }),
    doc('certificate', { valid_until: '01/01/2027' }),
    doc('certificate', { valid_until: 'lifetime' }),
  ];
  const list = listDeadlines(docs, now);
  assert.deepEqual(
    list.map(d => [d.date, d.daysLeft, d.status]),
    [
      ['2026-06-14', -1, 'past'],
      ['2026-06-15', 0, 'soon'],
      ['2027-01-01', 200, 'later'],
    ],
  );
  assert.equal(todayIn(new Date('2026-06-14T20:00:00Z')), '2026-06-15', 'already the next day in India');
});

test('calendar file is valid: escaped, folded by bytes, future events only', () => {
  const docs = [
    doc('certificate', { valid_until: '31/12/2026' }, { title: 'प्रमाण पत्र, कक्षा; '.repeat(6) }),
    doc('invoice', { due_date: '01/01/2020' }),
  ];
  const ics = toCalendar(listDeadlines(docs, now), now);
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 1);
  assert.match(ics, /DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101/);
  for (const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
  const unfolded = ics.replace(/\r\n /g, '');
  assert.ok(unfolded.includes('प्रमाण पत्र\\, कक्षा\\;'));
  assert.equal(ics.includes('\uFFFD'), false);
});

test('review queue puts errors first and leaves out approved documents', () => {
  const issue = (rule, severity) => ({ rule, severity, type: 'missing', fieldKeys: [], message: rule });
  const insights = buildInsights(
    [
      doc('invoice', {}, { confidence: 0.4 }),
      doc('invoice', {}, { issues: [issue('required.missing', 'error'), issue('required.missing', 'error')] }),
      doc('invoice', {}, { issues: [issue('required.missing', 'error')], review: { status: 'approved' } }),
      doc('certificate', {}),
    ],
    { now },
  );
  assert.deepEqual(
    insights.reviewQueue.map(d => d.reason),
    ['2 errors to resolve', 'Low confidence (40%)'],
  );
  assert.deepEqual(insights.review, { approved: 1, inReview: 0, open: 3 });
  assert.deepEqual(insights.confidence, { high: 3, medium: 0, low: 1 });
  assert.equal(insights.topIssues[0].rule, 'required.missing');
  assert.equal(insights.topIssues[0].count, 2, 'documents, not occurrences');
  assert.deepEqual(
    insights.byType.map(t => [t.type, t.count]),
    [
      ['invoice', 3],
      ['certificate', 1],
    ],
  );
  const empty = buildInsights([], { now });
  assert.equal(empty.averageConfidence, null);
  assert.equal(empty.spend.total, 0);
});

test('insights, calendar and bulk export are owner scoped and can be masked', async () => {
  const guest = 'insights_guest_12345678901234';
  const { _id, ...record } = doc(
    'marksheet',
    { student_name: 'Asha Verma', valid_until: '01/01/2099' },
    { title: 'Marksheet of Asha Verma' },
  );
  await saveGraph({ ...record, guestId: guest, filename: 'asha-verma.pdf' });
  const { _id: _2, ...second } = invoice('A-1', '=HYPERLINK("x")', 'Rs. 100', '05/01/2026');
  await saveGraph({ ...second, guestId: guest });
  const get = (path, id = guest) => fetch(base + path, { headers: id ? { 'x-guest-id': id } : {} });
  assert.equal((await get('/insights', null)).status, 401);
  assert.equal((await (await get('/insights', 'someone_else_1234567890123')).json()).documentCount, 0);
  const plain = await (await get('/insights')).json();
  assert.equal(plain.documentCount, 2);
  assert.equal(plain.deadlines[0].title, 'Marksheet of Asha Verma');
  assert.equal(/Asha|asha/.test(await (await get('/insights?redact=1')).text()), false);
  assert.equal(/Asha|asha/.test(await (await get('/deadlines.ics?redact=1')).text()), false);

  const csv = await (await get('/documents/export?format=csv')).text();
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^\uFEFF?Filename,Type,Title,Uploaded,Confidence,Review,Errors,Warnings,/);
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
  assert.equal(/Asha|asha/.test(await (await get('/documents/export?format=csv&redact=1')).text()), false);
  assert.equal((await (await get('/documents/export?format=json&type=invoice')).json()).documents.length, 1);
  assert.equal((await get('/documents/export?format=xml')).status, 400);
});
