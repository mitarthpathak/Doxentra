import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeExtraction } from '../lib/extract.js';
import { buildEntityGraph } from '../lib/entityGraph.js';

const document = (id, docType, fields) => ({
  _id: id,
  filename: id + '.pdf',
  extraction: normalizeExtraction({
    docType,
    docTypeConfidence: 1,
    title: id,
    fields: Object.entries(fields).map(([key, value]) => ({ key, value })),
  }),
});

const marksheet = document('sheet', 'marksheet', { student_name: 'Maple Finch', roll_number: 'DEMO701' });
const card = (name, number) =>
  document('card', 'identity_document', {
    document_name: 'Student ID card',
    holder_name: name,
    id_number: number,
  });

test('an empty workspace has no entities or relationships', () => {
  const graph = buildEntityGraph([]);
  assert.deepEqual(
    graph.nodes.map(n => n.id),
    ['workspace'],
  );
  assert.deepEqual(graph.edges, []);
  assert.deepEqual(graph.stats, { people: 0, organisations: 0, documents: 0, fields: 0, mismatches: 0 });
});

test('a shared identifier links documents even when the names differ', () => {
  const graph = buildEntityGraph([marksheet, card('Juniper Stone', 'DEMO701')]);
  assert.equal(graph.stats.people, 1);
  const person = graph.nodes.find(n => n.caption === 'Person');
  for (const id of ['doc:sheet', 'doc:card']) {
    assert.equal(graph.nodes.find(n => n.id === id).parentId, person.id);
    assert.ok(graph.edges.some(e => e.source === person.id && e.target === id && e.label === 'contains'));
  }
});

test('distinct names and identifiers keep the documents under separate people', () => {
  const graph = buildEntityGraph([marksheet, card('Juniper Stone', 'DEMO702')]);
  assert.equal(graph.stats.people, 2);
  const parents = ['doc:sheet', 'doc:card'].map(id => graph.nodes.find(n => n.id === id).parentId);
  assert.notEqual(parents[0], parents[1]);
  assert.deepEqual(new Set(parents), new Set(graph.nodes.filter(n => n.caption === 'Person').map(n => n.id)));
});

test('an invoice belongs to its seller and is billed to the buyer', () => {
  const invoice = document('bill', 'invoice', { seller_name: 'Fictional Supply', buyer_name: 'Example Works' });
  const graph = buildEntityGraph([invoice]);
  assert.equal(graph.stats.organisations, 2);
  const org = name => graph.nodes.find(n => n.caption === 'Organisation' && n.label === name).id;
  assert.equal(graph.nodes.find(n => n.id === 'doc:bill').parentId, org('Fictional Supply'));
  const billed = graph.edges.filter(e => e.label === 'billed to');
  assert.equal(billed.length, 1);
  assert.equal(billed[0].source, 'doc:bill');
  assert.equal(billed[0].target, org('Example Works'));
});
