import test from 'node:test';

process.env.MONGO_URI = '';
process.env.GEMINI_API_KEY = '';
process.env.AUTH_SECRET = 'test-secret';
process.env.VERCEL = '1';

const { default: app } = await import('../index.js');
const { runAccountSuite } = await import('./helpers/accountSuite.js');
const server = app.listen(0);
test.after(() => server.close());

test('accounts (in-memory backend)', t =>
  runAccountSuite(t, { base: `http://127.0.0.1:${server.address().port}/api` }));
