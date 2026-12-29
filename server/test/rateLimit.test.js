import test from 'node:test';
import assert from 'node:assert/strict';
import { rateLimit } from '../lib/rateLimit.js';

const windowMs = 5000;
const max = 2;
const message = 'Too many requests';
const ip = '192.0.2.1';

function request(limiter, req = { ip, headers: {} }) {
  const result = { nextCalls: 0, status: null, headers: {}, body: null };
  const res = {
    set(name, value) {
      result.headers[name] = value;
      return res;
    },
    status(code) {
      result.status = code;
      return res;
    },
    json(body) {
      result.body = body;
      return res;
    },
  };
  limiter(req, res, () => result.nextCalls++);
  return result;
}

function assertAllowed(result) {
  assert.deepEqual(result, { nextCalls: 1, status: null, headers: {}, body: null });
}

function assertBlocked(result, retryAfter) {
  assert.equal(result.nextCalls, 0);
  assert.equal(result.status, 429);
  assert.equal(result.headers['Retry-After'], retryAfter);
  assert.deepEqual(result.body, { success: false, error: message });
}

test('allows all requests up to the configured limit', t => {
  t.mock.timers.enable({ apis: ['Date'], now: 0 });
  const limiter = rateLimit({ windowMs, max, message });

  for (let i = 0; i < max; i++) assertAllowed(request(limiter));
});

test('rejects the next request with 429 and a rounded Retry-After header', t => {
  t.mock.timers.enable({ apis: ['Date'], now: 0 });
  const limiter = rateLimit({ windowMs, max, message });

  for (let i = 0; i < max; i++) assertAllowed(request(limiter));
  t.mock.timers.tick(1500);
  assertBlocked(request(limiter), '4');
});

test('counts requests from different IP addresses independently', t => {
  t.mock.timers.enable({ apis: ['Date'], now: 0 });
  const limiter = rateLimit({ windowMs, max, message });
  const other = { ip: '192.0.2.2', headers: {} };

  for (let i = 0; i < max; i++) assertAllowed(request(limiter));
  assertBlocked(request(limiter), '5');

  for (let i = 0; i < max; i++) assertAllowed(request(limiter, other));
  assertBlocked(request(limiter, other), '5');
});

test('resets the limit at the end of the fixed window', t => {
  t.mock.timers.enable({ apis: ['Date'], now: 0 });
  const limiter = rateLimit({ windowMs, max, message });

  for (let i = 0; i < max; i++) assertAllowed(request(limiter));
  t.mock.timers.tick(windowMs - 1);
  assertBlocked(request(limiter), '1');
  t.mock.timers.tick(1);

  for (let i = 0; i < max; i++) assertAllowed(request(limiter));
  assertBlocked(request(limiter), '5');
});

test('does not count requests without a custom key', t => {
  t.mock.timers.enable({ apis: ['Date'], now: 0 });
  const limiter = rateLimit({ windowMs, max, message, keyOf: req => req.account });
  const keyed = { ip, headers: {}, account: 'account-a' };
  const unkeyed = { ip, headers: {} };

  for (let i = 0; i < max + 1; i++) assertAllowed(request(limiter, unkeyed));
  for (let i = 0; i < max; i++) assertAllowed(request(limiter, keyed));
  assertBlocked(request(limiter, keyed), '5');
  assertAllowed(request(limiter, unkeyed));
});
