// Browser check of the app shell: addresses and the back button, the library
// and insights, the command palette, dialogs and account data.
// Expects the web app on :5173 and scripts/mock-api.mjs on :3001.
//   node scripts/test-shell-ui.mjs [screenshot directory]
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { launchOptions, loadChromium } from './lib/browser.mjs';

const WEB = process.env.DOXENTRA_UI_URL || 'http://localhost:5173';
const out = process.argv[2];
if (out) mkdirSync(out, { recursive: true });
const chromium = await loadChromium();
const browser = await chromium.launch(launchOptions());
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(10_000);
const problems = [];
page.on('pageerror', e => problems.push(e.message));
page.on('console', m => {
  if (m.type() === 'error' && !/status of 40[134]/.test(m.text())) problems.push(m.text());
});
const shot = name => out && page.screenshot({ path: path.join(out, `${name}.png`), fullPage: true });
const nav = name => page.locator('header nav button', { hasText: new RegExp(`^${name}$`) }).click();
const hash = () => page.evaluate(() => window.location.hash);
const dialog = page.getByRole('dialog');

try {
  await page.goto(WEB);
  const guest = 'shell_ui_' + Math.random().toString(36).slice(2).padEnd(16, '0');
  await page.evaluate(id => localStorage.setItem('doxentra_guest', id), guest);
  const upload = async names => {
    for (const name of names) {
      const r = await page.request.post(`${WEB}/api/extract`, {
        headers: { 'x-guest-id': guest },
        multipart: {
          files: {
            name,
            mimeType: 'application/pdf',
            buffer: readFileSync(new URL(`../samples/${name}`, import.meta.url)),
          },
        },
      });
      assert.equal(r.status(), 200, name);
    }
  };

  // An unknown address shows the home page.
  await page.goto(`${WEB}/#/constructor`);
  await page.reload();
  await page.locator('header nav button[aria-current="page"]', { hasText: /^Home$/ }).waitFor();

  // Empty workspace, then documents without an account.
  await page.goto(`${WEB}/#/insights`);
  await page.getByText('Insights appear here once you upload documents.').waitFor();
  await upload([
    'a-invoice-digital.pdf',
    'b-invoice-total-mismatch.pdf',
    'c-certificate-issued-after-expiry.pdf',
    'd-marksheet-wrong-total.pdf',
  ]);
  await page.reload();
  await page.getByTestId('review-queue').waitFor();
  assert.equal(await hash(), '#/insights', 'reload keeps the screen');
  assert.ok(
    (await page.getByTestId('review-queue').getByRole('button').count()) >= 2,
    'documents with errors are queued',
  );
  assert.ok((await page.getByTestId('spend').getByRole('img').count()) === 12, 'twelve months');
  await page.getByTestId('spend').getByText('View as table').click();
  assert.equal(await page.getByTestId('spend').locator('tbody tr').count(), 12);
  await page.getByTestId('spend').getByRole('img').last().focus();
  await shot('insights');
  // The samples are dated in the past, so add one coming deadline to the answer.
  await page.route('**/api/insights', async route => {
    const response = await route.fetch();
    const body = await response.json();
    const date = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
    body.deadlines.push({
      ...body.deadlines[0],
      fieldKey: 'coming',
      title: 'Coming deadline',
      date,
      daysLeft: 10,
      status: 'soon',
    });
    await route.fulfill({ response, json: body });
  });
  await page.reload();
  await page
    .getByTestId('deadlines')
    .getByRole('button', { name: /Coming deadline/ })
    .waitFor();
  assert.match(
    await page
      .getByTestId('deadlines')
      .getByRole('button', { name: /Coming deadline/ })
      .innerText(),
    /In 10 days/,
  );
  const [ics] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Add to calendar' }).click(),
  ]);
  assert.match(readFileSync(await ics.path(), 'utf8'), /^BEGIN:VCALENDAR/);
  await page.unroute('**/api/insights');

  // Open from the queue, back, forward, deep link, dead link.
  await page.getByTestId('review-queue').getByRole('button').first().click();
  await page.getByTestId('document-screen').waitFor();
  const link = await hash();
  assert.match(link, /^#\/document\/.+/);
  assert.match(await page.title(), /· Doxentra$/);
  await page.goBack();
  await page.getByTestId('insights-screen').waitFor();
  await page.goForward();
  await page.getByTestId('document-screen').waitFor();
  await page.evaluate(() => sessionStorage.clear());
  await page.goto('about:blank');
  await page.goto(`${WEB}/${link}`);
  await page.getByTestId('document-screen').waitFor();
  await page.goto(`${WEB}/#/document/ffffffffffffffffffffffff`);
  await page.getByText('This document was deleted, or belongs to another account or browser.').waitFor();
  await page.getByRole('button', { name: 'Open library' }).click();

  // Library: filters, export, keyboard, delete.
  const cards = page.getByTestId('document-card');
  await cards.first().waitFor();
  assert.equal(await cards.count(), 4);
  await shot('library');
  await page.getByLabel('Document type').selectOption('invoice');
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="document-card"]').length === 2);
  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'All as CSV' }).click(),
  ]);
  assert.equal(
    readFileSync(await csv.path(), 'utf8')
      .trim()
      .split('\r\n').length,
    3,
    'a heading and two invoices',
  );
  await page.getByLabel('Document type').selectOption('');
  await page.getByLabel('Filter documents').fill('no such document');
  await page.getByText('No documents match these filters.').waitFor();
  await page.getByLabel('Filter documents').fill('');
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="document-card"]').length === 4);
  await cards.first().focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('document-screen').waitFor();

  // Command palette: commands, documents, keyboard only.
  await page.keyboard.press('Control+k');
  await dialog.waitFor();
  await page.keyboard.type('packets');
  await page.keyboard.press('Enter');
  await page.getByTestId('packet-screen').waitFor();
  await dialog.waitFor({ state: 'detached' });
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: /Search documents/ }).fill('certificate');
  await page.locator('[id^="command-doc-"]').first().waitFor();
  await shot('palette');
  await page.locator('[id^="command-doc-"]').first().click();
  await page.getByTestId('document-screen').waitFor();

  // Cases: create, delete.
  await nav('Packets');
  await page.getByLabel('Case title').fill('Shell case');
  await page.getByTestId('packet-screen').getByRole('checkbox').first().check();
  await page.getByRole('button', { name: 'Create case' }).click();
  page.once('dialog', d => d.accept());
  await page.getByRole('button', { name: 'Delete case' }).click();
  await page.getByText('Create a case from the documents you have uploaded.').waitFor();

  // Sign up: labelled fields, focus kept inside, Escape returns focus.
  const signIn = page.getByRole('button', { name: 'Sign In', exact: true });
  await dialog.waitFor({ state: 'detached' });
  await signIn.click();
  await dialog.waitFor();
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'auth-email');
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    assert.ok(
      await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]'))),
      'focus stays in the dialog',
    );
  }
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.equal(
    await page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
    'Sign In',
    'focus returns',
  );
  await signIn.click();
  await dialog.getByRole('button', { name: 'Sign Up', exact: true }).click();
  await dialog.locator('form[aria-busy], form').first().waitFor();
  await page.waitForFunction(
    () => document.querySelectorAll('#auth-email').length === 1 && document.querySelector('#auth-age'),
  );
  const email = `${guest}@example.com`;
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Phone Number').fill('9876543210');
  await page.getByLabel('Password', { exact: true }).fill('short');
  await page.getByLabel('Age').fill('30');
  await dialog.locator('button[type="submit"]').click();
  await dialog.getByRole('alert').waitFor();
  await page.getByLabel('Password', { exact: true }).fill('shell-pass-1');
  await dialog.locator('button[type="submit"]').click();
  const account = page.getByRole('button', { name: 'Account menu' });
  await account.waitFor();

  // The guest's documents moved to the account.
  await nav('History');
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="document-card"]').length === 4);
  await account.click();
  await page.getByRole('button', { name: 'Account and data' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Shell Tester');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await page.getByText('Profile saved.').waitFor();
  await page.getByLabel('Current password').fill('wrong-pass');
  await page.getByLabel('New password').fill('shell-pass-2');
  await page.getByRole('button', { name: 'Change password' }).click();
  await page.getByText('Your current password is not correct.').waitFor();
  await page.getByLabel('Current password').fill('shell-pass-1');
  await page.getByRole('button', { name: 'Change password' }).click();
  await page.getByText('Password changed.').waitFor();
  await shot('account');
  const [data] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download all data' }).click(),
  ]);
  assert.equal(JSON.parse(readFileSync(await data.path(), 'utf8')).documents.length, 4);
  await page.getByRole('button', { name: 'Delete account…' }).click();
  await page.getByLabel('Enter your password to confirm').fill('shell-pass-2');
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Delete everything' }).click()]);
  await signIn.waitFor();
  assert.equal(await hash(), '#/');
  const login = await page.request.post(`${WEB}/api/auth/login`, { data: { email, password: 'shell-pass-2' } });
  assert.equal(login.status(), 401, 'the account is gone');

  // A phone, and a screen that fails to load.
  await page.setViewportSize({ width: 360, height: 740 });
  await upload(['a-invoice-digital.pdf', 'b-invoice-total-mismatch.pdf']);
  for (const screen of ['insights', 'history']) {
    await page.goto(`${WEB}/#/${screen}`);
    await page.getByRole('heading', { level: 2 }).waitFor();
    await page.waitForTimeout(400);
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      `${screen} fits a 360 px screen`,
    );
    await shot(`${screen}-mobile`);
  }
  assert.deepEqual(problems, []);
  console.log(
    'PASS: links, back button, reload, dead link, guest library, filters, export, insights, palette, cases, dialogs, account data and deletion, mobile layout.',
  );
} catch (err) {
  await shot('failure');
  console.error('Page problems:', problems);
  throw err;
} finally {
  await browser.close();
}
