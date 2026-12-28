import express from 'express';
import {
  countFileReferences,
  createUser,
  deleteOwnerData,
  deleteUser,
  findUserByEmail,
  listAllRecords,
  listPackets,
  updateUser,
} from '../lib/db.js';
import { checkPassword, createToken, hashPassword, publicUser, requireAuth } from '../lib/auth.js';
import { rateLimit } from '../lib/rateLimit.js';
import { isGuest, requireOwner } from '../lib/owner.js';
import { deleteObject } from '../lib/storage.js';
import { toJsonExport } from '../lib/documentView.js';

const router = express.Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many attempts. Please wait a few minutes.',
});

// Guessing one account's password from many addresses is limited as well.
const accountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  message: 'Too many attempts for this account. Please wait a few minutes.',
  keyOf: req => (req.user ? String(req.user._id) : clean(req.body?.email).toLowerCase()),
});
const exportLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 10,
  message: 'Please wait a few minutes before exporting again.',
});

const MIN_PASSWORD = 8;
const MAX_PASSWORD = 200;
const passwordProblem = password =>
  password.length < MIN_PASSWORD
    ? `Password must be at least ${MIN_PASSWORD} characters.`
    : password.length > MAX_PASSWORD
      ? `Password must be at most ${MAX_PASSWORD} characters.`
      : null;
const text = v => (typeof v === 'string' ? v : '');
const fail = (res, status, error) => res.status(status).json({ success: false, error });

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const clean = v => (typeof v === 'string' ? v.trim() : '');

router.post('/auth/signup', authLimiter, async (req, res) => {
  const email = clean(req.body?.email).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const phone = clean(req.body?.phone);
  const age = Number(req.body?.age);
  const name = clean(req.body?.name) || email.split('@')[0];

  if (!EMAIL_RE.test(email))
    return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
  if (passwordProblem(password)) return fail(res, 400, passwordProblem(password));
  if (!phone) return res.status(400).json({ success: false, error: 'Phone number is required.' });
  if (!Number.isInteger(age) || age < 1 || age > 120)
    return res.status(400).json({ success: false, error: 'Please enter a valid age.' });

  if (await findUserByEmail(email)) {
    return res
      .status(409)
      .json({ success: false, error: 'An account with this email already exists. Please sign in.' });
  }
  try {
    const user = await createUser({ email, name, phone, age, passwordHash: await hashPassword(password) });
    res.status(201).json({ success: true, token: createToken(user), user: publicUser(user) });
  } catch (err) {
    if (err?.code === 11000) {
      return res
        .status(409)
        .json({ success: false, error: 'An account with this email already exists. Please sign in.' });
    }
    throw err;
  }
});

router.post('/auth/login', authLimiter, accountLimiter, async (req, res) => {
  const email = clean(req.body?.email).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const user = email ? await findUserByEmail(email) : null;
  if (!(await checkPassword(user, password))) {
    return res.status(401).json({ success: false, error: 'Invalid email or password.' });
  }
  res.json({ success: true, token: createToken(user), user: publicUser(user) });
});

router.get('/auth/me', requireAuth, (req, res) => {
  res.json({ success: true, user: publicUser(req.user) });
});

/** PATCH /api/auth/me { name?, phone?, age? } */
router.patch('/auth/me', requireAuth, async (req, res) => {
  const patch = {};
  if (req.body?.name !== undefined) {
    patch.name = clean(req.body.name).slice(0, 80);
    if (!patch.name) return fail(res, 400, 'Please enter your name.');
  }
  if (req.body?.phone !== undefined) {
    patch.phone = clean(req.body.phone).slice(0, 30);
    if (!patch.phone) return fail(res, 400, 'Phone number is required.');
  }
  if (req.body?.age !== undefined) {
    patch.age = Number(req.body.age);
    if (!Number.isInteger(patch.age) || patch.age < 1 || patch.age > 120)
      return fail(res, 400, 'Please enter a valid age.');
  }
  const user = Object.keys(patch).length ? await updateUser(req.user._id, patch) : req.user;
  res.json({ success: true, user: publicUser(user) });
});

/** POST /api/auth/password { currentPassword, newPassword }: other devices are signed out. */
router.post('/auth/password', requireAuth, accountLimiter, async (req, res) => {
  const next = text(req.body?.newPassword);
  if (passwordProblem(next)) return fail(res, 400, passwordProblem(next));
  // 403, not 401: the session is fine, so the browser must not drop it.
  if (!(await checkPassword(req.user, text(req.body?.currentPassword))))
    return fail(res, 403, 'Your current password is not correct.');
  const user = await updateUser(req.user._id, { passwordHash: await hashPassword(next) }, { newSessions: true });
  res.json({ success: true, token: createToken(user), user: publicUser(user) });
});

/** POST /api/auth/logout-all: sign out every other device; this one gets a new token. */
router.post('/auth/logout-all', requireAuth, async (req, res) => {
  const user = await updateUser(req.user._id, {}, { newSessions: true });
  res.json({ success: true, token: createToken(user) });
});

/** GET /api/account/export: everything stored for this account or guest workspace, as one JSON file. */
router.get('/account/export', requireOwner, exportLimiter, async (req, res) => {
  const [records, packets] = await Promise.all([listAllRecords(req.owner), listPackets(req.owner, 0)]);
  res.set('Content-Disposition', 'attachment; filename="doxentra-data.json"');
  res.json({
    exportedAt: new Date().toISOString(),
    account: req.user ? { ...publicUser(req.user), createdAt: req.user.createdAt } : { guest: true },
    documents: records
      .filter(r => r.extraction)
      .map(r => {
        const { exportedAt, ...doc } = toJsonExport(r);
        return { ...doc, pageText: r.extraction.rawTextByPage || [] };
      }),
    conceptMaps: records
      .filter(r => r.graph)
      .map(r => ({
        id: String(r._id),
        filename: r.filename,
        createdAt: r.createdAt,
        metadata: r.metadata,
        graph: r.graph,
      })),
    packets: packets.map(p => ({
      id: String(p._id),
      title: p.title,
      documentIds: p.documentIds,
      policyId: p.policyId,
      updatedAt: p.updatedAt,
    })),
  });
});

/** Remove an owner's records, then the originals no other record uses. */
async function eraseOwner(owner) {
  const { files, ...counts } = await deleteOwnerData(owner);
  for (const file of files) {
    // When the count fails, keep the file: another workspace may need it.
    if (!(await countFileReferences(file.path).catch(() => 1))) await deleteObject(file);
  }
  return counts;
}

/** DELETE /api/account { password }: the account and everything stored for it. */
router.delete('/account', requireAuth, accountLimiter, async (req, res) => {
  if (!(await checkPassword(req.user, text(req.body?.password))))
    return fail(res, 403, 'Your password is not correct.');
  const deleted = await eraseOwner(req.user);
  await deleteUser(req.user._id);
  res.json({ success: true, deleted });
});

/** DELETE /api/workspace { confirm: true }: everything in a guest workspace. */
router.delete('/workspace', requireOwner, async (req, res) => {
  if (!isGuest(req.owner)) return fail(res, 400, 'Signed-in data is removed by deleting the account.');
  if (req.body?.confirm !== true) return fail(res, 400, 'Please confirm that this workspace should be deleted.');
  res.json({ success: true, deleted: await eraseOwner(req.owner) });
});

export default router;
