import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createPacket, saveGraph } from '../../lib/db.js';

/** Cases stay usable when their documents are deleted; run against both backends. */
export async function runPacketSuite(t, { base }) {
  const guest = `packets_${crypto.randomBytes(12).toString('hex')}`;
  const call = (path, method = 'GET', body, id = guest) =>
    fetch(base + path, {
      method,
      headers: { 'x-guest-id': id, 'content-type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  const save = async (filename, createdAt = new Date()) =>
    String(
      (
        await saveGraph({
          filename,
          guestId: guest,
          source: 'ai',
          createdAt,
          extraction: {
            docType: 'certificate',
            title: filename,
            fields: [],
            issues: [],
            rawTextByPage: ['x'],
            pageCount: 1,
            overallConfidence: 0.9,
          },
        })
      )._id,
    );
  const [a, b, rules] = await Promise.all([save('a.pdf'), save('b.pdf'), save('rules.pdf')]);

  await t.test('deleting a document takes it out of the case, which stays editable', async () => {
    const { packet } = await (await call('/packets', 'POST', { title: 'Case', documentIds: [a, b] })).json();
    assert.equal((await call(`/documents/${a}`, 'DELETE')).status, 200);
    const detail = (await (await call(`/packets/${packet.id}`)).json()).packet;
    assert.deepEqual(detail.documentIds, [b]);
    assert.equal(detail.missingDocuments, 0);
    assert.equal(
      (await call(`/packets/${packet.id}`, 'PUT', { title: 'Renamed', documentIds: detail.documentIds })).status,
      200,
    );
  });

  await t.test('a case saved with documents that are already gone can be repaired', async () => {
    const lost = a; // deleted above
    const lostPolicy = '0123456789abcdef01234567';
    const saved = await createPacket(
      { guestId: guest },
      { title: 'Old', documentIds: [lost, b], policyId: lostPolicy },
    );
    const detail = (await (await call(`/packets/${saved._id}`)).json()).packet;
    assert.equal(detail.missingDocuments, 1);
    assert.equal(detail.policyId, null);
    assert.equal((await call(`/packets/${saved._id}`, 'PUT', { title: 'Old', documentIds: [lost] })).status, 400);
    const fixed = await call(`/packets/${saved._id}`, 'PUT', {
      title: 'Old',
      documentIds: [lost, b],
      policyId: lostPolicy,
    });
    assert.equal(fixed.status, 200);
    assert.deepEqual((await fixed.json()).packet.documentIds, [b]);
    assert.equal(
      (await call('/packets', 'POST', { title: 'New', documentIds: [lost, b] })).status,
      404,
      'a new case still rejects unknown documents',
    );
  });

  await t.test('only the owner can delete a case, and its documents are kept', async () => {
    const { packet } = await (await call('/packets', 'POST', { title: 'Temporary', documentIds: [b, rules] })).json();
    assert.equal((await call(`/packets/${packet.id}`, 'DELETE', null, 'someone_else_1234567890123')).status, 404);
    assert.equal((await call(`/packets/${packet.id}`, 'DELETE')).status, 200);
    assert.equal((await call(`/packets/${packet.id}`)).status, 404);
    assert.equal((await call('/packets/not-an-id', 'DELETE')).status, 404);
    assert.equal((await call(`/documents/${b}`)).status, 200);
  });
}
