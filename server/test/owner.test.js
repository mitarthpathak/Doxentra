import assert from 'node:assert/strict';
import test from 'node:test';
import { attachOwner, guestIdOf, ownerFields, ownerKey, ownerLabel, requireOwner } from '../lib/owner.js';

const guestId = 'aB0_-'.repeat(4);
const user = { _id: 'example', email: 'user@example.test' };
const request = id => ({ headers: { 'x-guest-id': id } });

test('guestIdOf checks the alphabet and both length boundaries', () => {
  for (const id of [guestId, 'z'.repeat(64)]) {
    assert.equal(guestIdOf(request(id)), id);
  }
  for (const id of [undefined, 'x'.repeat(19), 'x'.repeat(65), guestId + '!']) {
    assert.equal(guestIdOf(request(id)), null);
  }
});

test('attachOwner prefers the account and blocks guest fallback during an outage', t => {
  const next = t.mock.fn();
  const signedIn = { ...request(guestId), user };
  const guest = request(guestId);
  const unavailable = { ...request(guestId), accountUnavailable: true };
  attachOwner(signedIn, {}, next);
  attachOwner(guest, {}, next);
  attachOwner(unavailable, {}, next);
  assert.equal(signedIn.owner, user);
  assert.deepEqual(guest.owner, { guestId });
  assert.equal(unavailable.owner, null);
  assert.equal(next.mock.callCount(), 3);
});

test('requireOwner sends 401 and stops an anonymous request', t => {
  const next = t.mock.fn();
  const res = {
    status: t.mock.fn(function () {
      return this;
    }),
    json: t.mock.fn(),
  };
  requireOwner({ owner: null }, res, next);
  assert.equal(res.status.mock.calls[0].arguments[0], 401);
  assert.equal(res.json.mock.calls[0].arguments[0].success, false);
  assert.equal(next.mock.callCount(), 0);
});

test('requireOwner returns a retryable 503 when the account service is unavailable', t => {
  const next = t.mock.fn();
  const res = {
    set: t.mock.fn(function () {
      return this;
    }),
    status: t.mock.fn(function () {
      return this;
    }),
    json: t.mock.fn(),
  };
  requireOwner({ owner: null, accountUnavailable: true }, res, next);
  assert.deepEqual(res.set.mock.calls[0].arguments, ['Retry-After', '30']);
  assert.equal(res.status.mock.calls[0].arguments[0], 503);
  assert.equal(res.json.mock.calls[0].arguments[0].success, false);
  assert.equal(next.mock.callCount(), 0);
});

test('owner helpers distinguish accounts, guests and anonymous requests', () => {
  assert.deepEqual(ownerFields(user), { userId: user._id });
  assert.equal(ownerKey(user), 'u_example');
  assert.equal(ownerLabel(user), user.email);

  const guest = { guestId };
  assert.deepEqual(ownerFields(guest), { userId: null, guestId });
  assert.equal(ownerKey(guest), `g_${guestId}`);
  assert.equal(ownerLabel(guest), 'guest');

  assert.deepEqual(ownerFields(null), { userId: null });
  assert.equal(ownerKey(null), 'anon');
  assert.equal(ownerLabel(null), 'anonymous');
});
