/**
 * Headers for every API response. The API serves JSON, exports and uploaded
 * originals, never pages, so nothing it returns may run as a document, be
 * framed by another site, or stay in a shared cache.
 */
export function securityHeaders(_req, res, next) {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'Cache-Control': 'private, no-store',
  });
  next();
}
