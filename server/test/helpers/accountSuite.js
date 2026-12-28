import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createJob, createPacket, getJob, listAllRecords, saveGraph } from '../../lib/db.js';
import { createToken } from '../../lib/auth.js';
import { getObject, putObject } from '../../lib/storage.js';
import { toCsv } from '../../lib/documentView.js';

/** Sessions, account data and deletion; run against both storage backends. */
export async function runAccountSuite(t, { base }) {
  const call = (path, method = 'GET', body, headers = {}) =>
    fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  const bearer = token => ({ authorization: `Bearer ${token}` });
  const signUp = async () => {
    const email = `acct${crypto.randomBytes(6).toString('hex')}@example.com`;
    const r = await call('/auth/signup', 'POST', { email, password: 'secret12', phone: '1', age: 20 });
    assert.equal(r.status, 201);
    return { email, ...(await r.json()) };
  };
  const extraction = (text = 'hello') => ({
    docType: 'other',
    title: 'Doc',
    fields: [],
    entities: [],
    tables: [],
    issues: [],
    rawTextByPage: [text],
    pageCount: 1,
    overallConfidence: 0.9,
  });

  await t.test('responses carry protective headers and health does not expose internals', async () => {
    const r = await call('/health');
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('x-frame-options'), 'DENY');
    assert.match(r.headers.get('content-security-policy'), /default-src 'none'/);
    assert.match(r.headers.get('cache-control'), /no-store/);
    assert.equal('mongodbError' in (await r.json()), false);
  });

  await t.test('a token signed with the old public default key is rejected', async () => {
    const { user } = await signUp();
    const payload = Buffer.from(JSON.stringify({ sub: user.id, exp: Date.now() + 1e6 })).toString('base64url');
    const key = crypto.createHash('sha256').update('||doxentra').digest('hex');
    const forged = `${payload}.${crypto.createHmac('sha256', key).update(payload).digest('base64url')}`;
    const saved = process.env.AUTH_SECRET;
    delete process.env.AUTH_SECRET;
    try {
      assert.equal((await call('/auth/me', 'GET', null, bearer(forged))).status, 401);
      assert.equal((await call('/auth/me', 'GET', null, bearer(createToken({ _id: user.id })))).status, 200);
    } finally {
      process.env.AUTH_SECRET = saved;
    }
  });

  await t.test('changing the password signs out other devices and keeps this one', async () => {
    const { email, token } = await signUp();
    assert.equal(
      (await call('/auth/password', 'POST', { currentPassword: 'nope1234', newPassword: 'better-pass' }, bearer(token)))
        .status,
      403,
    );
    assert.equal(
      (await call('/auth/password', 'POST', { currentPassword: 'secret12', newPassword: 'short' }, bearer(token)))
        .status,
      400,
    );
    const r = await call(
      '/auth/password',
      'POST',
      { currentPassword: 'secret12', newPassword: 'better-pass' },
      bearer(token),
    );
    assert.equal(r.status, 200);
    const next = (await r.json()).token;
    assert.equal((await call('/auth/me', 'GET', null, bearer(token))).status, 401);
    assert.equal((await call('/auth/me', 'GET', null, bearer(next))).status, 200);
    assert.equal((await call('/auth/login', 'POST', { email, password: 'secret12' })).status, 401);
    assert.equal((await call('/auth/login', 'POST', { email, password: 'better-pass' })).status, 200);

    const all = await (await call('/auth/logout-all', 'POST', {}, bearer(next))).json();
    assert.equal((await call('/auth/me', 'GET', null, bearer(next))).status, 401);
    assert.equal((await call('/auth/me', 'GET', null, bearer(all.token))).status, 200);
  });

  await t.test('profile edits are validated and never return the password hash', async () => {
    const { token } = await signUp();
    assert.equal((await call('/auth/me', 'PATCH', { name: '  ' }, bearer(token))).status, 400);
    assert.equal((await call('/auth/me', 'PATCH', { age: 400 }, bearer(token))).status, 400);
    const { user } = await (
      await call('/auth/me', 'PATCH', { name: 'Asha Rao', passwordHash: 'x', tokenVersion: 9 }, bearer(token))
    ).json();
    assert.equal(user.name, 'Asha Rao');
    assert.equal('passwordHash' in user, false);
    assert.equal((await call('/auth/me', 'GET', null, bearer(token))).status, 200);
  });

  await t.test("export contains only the owner's data; deleting the account removes all of it", async () => {
    const mine = await signUp();
    const other = await signUp();
    const own = await putObject('acct/own.pdf', Buffer.from('own'), 'application/pdf');
    const shared = await putObject('acct/shared.pdf', Buffer.from('shared'), 'application/pdf');
    const doc = await saveGraph({
      filename: 'mine.pdf',
      userId: mine.user.id,
      source: 'ai',
      extraction: extraction('my page'),
      file: own,
    });
    await saveGraph({
      filename: 'mine-2.pdf',
      userId: mine.user.id,
      source: 'ai',
      extraction: extraction(),
      file: shared,
    });
    await saveGraph({
      filename: 'theirs.pdf',
      userId: other.user.id,
      source: 'ai',
      extraction: extraction(),
      file: shared,
    });
    await createPacket({ _id: mine.user.id }, { title: 'Case', documentIds: [String(doc._id)] });
    const job = await createJob({
      userId: mine.user.id,
      items: [
        {
          id: 'a',
          filename: 'queued.pdf',
          status: 'queued',
          storagePath: 'acct/queued.pdf',
          storageDriver: own.driver,
        },
      ],
    });
    await putObject('acct/queued.pdf', Buffer.from('queued'), 'application/pdf');

    const data = await (await call('/account/export', 'GET', null, bearer(mine.token))).json();
    assert.deepEqual(data.documents.map(d => d.filename).sort(), ['mine-2.pdf', 'mine.pdf']);
    assert.deepEqual(data.documents.find(d => d.filename === 'mine.pdf').pageText, ['my page']);
    assert.equal(data.packets[0].title, 'Case');
    assert.equal(data.account.email, mine.email);
    assert.equal(JSON.stringify(data).includes('scrypt$'), false);

    assert.equal((await call('/account', 'DELETE', { password: 'wrong-pass' }, bearer(mine.token))).status, 403);
    const gone = await call('/account', 'DELETE', { password: 'secret12' }, bearer(mine.token));
    assert.deepEqual((await gone.json()).deleted, { documents: 2, packets: 1 });
    assert.equal((await call('/auth/me', 'GET', null, bearer(mine.token))).status, 401);
    assert.equal((await call('/auth/login', 'POST', { email: mine.email, password: 'secret12' })).status, 401);
    assert.equal(await getJob(job._id), null);
    assert.equal(await getObject(own), null);
    assert.equal(await getObject({ path: 'acct/queued.pdf', driver: own.driver }), null);
    assert.equal((await getObject(shared)).toString(), 'shared', 'a file another account uses is kept');
    assert.equal((await listAllRecords({ _id: other.user.id })).length, 1);
  });

  await t.test('a guest can clear only their own workspace, after confirming', async () => {
    const a = { 'x-guest-id': 'guest_a_12345678901234567890' };
    const b = { 'x-guest-id': 'guest_b_12345678901234567890' };
    for (const h of [a, b])
      await saveGraph({ filename: 'g.pdf', guestId: h['x-guest-id'], source: 'ai', extraction: extraction() });
    assert.equal((await call('/workspace', 'DELETE', {}, a)).status, 400);
    assert.equal((await call('/workspace', 'DELETE', { confirm: true })).status, 401);
    assert.equal((await call('/workspace', 'DELETE', { confirm: true }, a)).status, 200);
    assert.equal((await (await call('/documents', 'GET', null, a)).json()).documents.length, 0);
    assert.equal((await (await call('/documents', 'GET', null, b)).json()).documents.length, 1);
    const { token } = await signUp();
    assert.equal((await call('/workspace', 'DELETE', { confirm: true }, { ...a, ...bearer(token) })).status, 400);
  });

  await t.test('CSV cells cannot start a formula, while plain negative numbers stay numbers', () => {
    const csv = value =>
      toCsv({ _id: '1', filename: 'x', extraction: { ...extraction(), fields: [{ key: 'k', label: 'k', value }] } });
    for (const bad of ['=1+1', "-2+3+cmd|' /C calc'!A0", '+1', '@SUM(A1)', '-1;=2'])
      assert.ok(csv(bad).includes(`'${bad}`), bad);
    for (const ok of ['-5', '-1,250.50', '-12%']) assert.ok(!csv(ok).includes(`'${ok}`), ok);
  });

  await t.test('guessing one account is limited even from many addresses', async () => {
    const { email } = await signUp();
    const statuses = [];
    for (let i = 0; i < 52; i++) {
      const r = await call(
        '/auth/login',
        'POST',
        { email, password: 'wrong-pass' },
        { 'x-forwarded-for': `203.0.113.${i}` },
      );
      statuses.push(r.status);
    }
    assert.equal(statuses[0], 401);
    assert.equal(statuses.at(-1), 429);
  });
}
