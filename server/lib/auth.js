import crypto from 'crypto';
import { promisify } from 'util';
import { findUserById, isDatabaseDown } from './db.js';

const scrypt = promisify(crypto.scrypt);
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

const processSecret = crypto.randomBytes(32).toString('hex');
let warned = false;
const warnOnce = message => {
  if (!warned) console.warn(`[Auth] ${message} Set AUTH_SECRET in production.`);
  warned = true;
};
function secret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  const { MONGO_URI = '', GEMINI_API_KEY = '' } = process.env;
  // With nothing secret to derive from, a derived key would be public and
  // anyone could sign a token. Accounts are in memory then, so a key that
  // lives as long as the process loses nothing.
  if (!MONGO_URI && !GEMINI_API_KEY) {
    warnOnce('AUTH_SECRET is not set; using a random key until restart.');
    return processSecret;
  }
  // Otherwise derive a stable key from the other server secrets so tokens
  // still survive restarts and work across serverless instances.
  warnOnce('AUTH_SECRET is not set; deriving one.');
  return crypto.createHash('sha256').update(`${MONGO_URI}|${GEMINI_API_KEY}|doxentra`).digest('hex');
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password, stored) {
  const [scheme, saltB64, keyB64] = String(stored || '').split('$');
  if (scheme !== 'scrypt' || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, 'base64');
  const actual = await scrypt(password, Buffer.from(saltB64, 'base64'), expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

/**
 * Check a sign-in. An unknown e-mail costs the same scrypt work as a wrong
 * password, so response times do not reveal which addresses have accounts.
 */
let decoyHash;
export async function checkPassword(user, password) {
  decoyHash ??= hashPassword(crypto.randomBytes(16).toString('hex'));
  const matches = await verifyPassword(password, user?.passwordHash || (await decoyHash));
  return Boolean(user) && matches;
}

const b64url = buf => Buffer.from(buf).toString('base64url');
const sign = data => crypto.createHmac('sha256', secret()).update(data).digest('base64url');

export function createToken(user) {
  const payload = b64url(
    JSON.stringify({ sub: String(user._id), v: user.tokenVersion || 0, exp: Date.now() + TOKEN_TTL_MS }),
  );
  return `${payload}.${sign(payload)}`;
}

function readToken(token) {
  const [payload, sig] = String(token || '').split('.');
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data.exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}

/** Public shape of a user (never includes the password hash). */
export function publicUser(user) {
  return {
    id: String(user._id),
    email: user.email,
    name: user.name || user.email.split('@')[0],
    phone: user.phone || '',
    age: user.age ?? null,
  };
}

/**
 * Attaches req.user when a valid Bearer token is sent; never rejects. When the
 * account store cannot be reached, req.accountUnavailable is set instead, so a
 * short outage is not mistaken for a signed-out browser.
 */
export async function optionalAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const data = header.startsWith('Bearer ') ? readToken(header.slice(7)) : null;
    if (data) {
      try {
        const user = await findUserById(data.sub);
        // Tokens issued before versions existed count as version 0.
        if (user && (user.tokenVersion || 0) === (data.v || 0)) req.user = user;
        else if (!user && isDatabaseDown()) req.accountUnavailable = true;
      } catch (err) {
        req.accountUnavailable = true;
        throw err;
      }
    }
  } catch (err) {
    console.error('[Auth] token lookup failed:', err.message);
  }
  next();
}

export const accountUnavailable = res =>
  res
    .set('Retry-After', '30')
    .status(503)
    .json({ success: false, error: 'Your account cannot be reached right now. Please try again in a moment.' });

export function requireAuth(req, res, next) {
  if (!req.user && req.accountUnavailable) return accountUnavailable(res);
  if (!req.user) return res.status(401).json({ success: false, error: 'Please sign in to continue.' });
  next();
}
