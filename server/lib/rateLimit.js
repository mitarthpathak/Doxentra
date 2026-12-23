/**
 * Small fixed-window rate limiter (per server instance), per IP by default.
 * keyOf(req) counts something else; requests it returns nothing for are free.
 */
export function rateLimit({ windowMs, max, message, keyOf }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = keyOf ? keyOf(req) : req.ip || req.headers['x-forwarded-for'] || 'unknown';
    if (!key) return next();
    let entry = hits.get(key);
    if (!entry || entry.reset <= now) {
      entry = { count: 0, reset: now + windowMs };
      hits.set(key, entry);
    }
    entry.count++;
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
    }
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.reset - now) / 1000)));
      return res.status(429).json({ success: false, error: message });
    }
    next();
  };
}
