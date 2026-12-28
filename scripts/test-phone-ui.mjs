// Browser check of the phone app: home, tab bar, sheets (open, swipe away), camera,
// document tabs, pinch to zoom, asking, dark mode, and nothing wider than the screen.
// Expects the web app on :5173 and scripts/mock-api.mjs on :3001.
// DOXENTRA_SHOTS=<dir> also saves a screenshot of every step.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { launchOptions } from './lib/browser.mjs';

const WEB = process.env.WEB_URL || process.env.DOXENTRA_UI_URL || 'http://localhost:5173';
const SHOTS = process.env.DOXENTRA_SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const sample = name => ({
  name,
  mimeType: /\.jpe?g$/.test(name) ? 'image/jpeg' : 'application/pdf',
  buffer: readFileSync(new URL(`../samples/${name}`, import.meta.url)),
});

const browser = await chromium.launch(launchOptions());
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  colorScheme: 'light',
});
const page = await context.newPage();
page.setDefaultTimeout(20_000);
const problems = [];
page.on('pageerror', e => problems.push(e.message));
page.on('console', m => m.type() === 'error' && problems.push(m.text()));
const cdp = await context.newCDPSession(page);

const tabs = page.getByRole('navigation', { name: 'Screens' });
const tab = name => tabs.getByRole('button', { name, exact: true }).tap();
const sheet = page.getByRole('dialog');
const more = async name => {
  await tab('More');
  await sheet.getByRole('button', { name }).tap();
  await sheet.waitFor({ state: 'detached' });
};
/** Every step ends here: the page fits the narrowest and widest common phones. */
async function fits(name) {
  for (const width of [320, 430, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(150);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(wide <= 0, `${name} is ${wide}px wider than a ${width}px screen`);
  }
  if (SHOTS) {
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${SHOTS}/${name}.png` });
  }
}
/** Real touch input: each step is the list of fingers on the glass. */
async function touch(steps) {
  const points = fingers => fingers.map(([x, y], id) => ({ x, y, id }));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(steps[0]) });
  for (const step of steps.slice(1)) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(step) });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const swipe = (from, to, steps = 10) =>
  touch(
    Array.from({ length: steps + 1 }, (_, i) => [
      [from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps],
    ]),
  );

try {
  // Home, and the app can be installed.
  await page.goto(WEB);
  await page.getByTestId('phone-hero').waitFor();
  const manifest = await (await page.request.get(`${WEB}/manifest.webmanifest`)).json();
  for (const icon of manifest.icons)
    assert.match((await page.request.get(`${WEB}${icon.src}`)).headers()['content-type'], /image\/png/);
  await fits('home');
  const start = await page.getByTestId('phone-hero').getByRole('button', { name: 'Scan a document' }).boundingBox();
  const bar = await tabs.boundingBox();
  assert.ok(start.y + start.height < bar.y, 'the main button is clear of the tab bar');
  for (const button of await tabs.getByRole('button').all()) {
    const box = await button.boundingBox();
    assert.ok(box.width >= 44 && box.height >= 44, 'tabs are big enough for a thumb');
  }

  // A sheet springs back after a short pull and closes after a long one; focus returns.
  await page.getByRole('button', { name: 'Sign In', exact: true }).tap();
  await sheet.waitFor();
  await page.waitForTimeout(700);
  const grip = async () => {
    const box = await page.getByTestId('sheet-handle').boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  let [x, y] = await grip();
  await swipe([x, y], [x, y + 40], 24);
  await page.waitForTimeout(700);
  assert.ok(Math.abs((await grip())[1] - y) < 2, 'a short pull springs back');
  await fits('sign-in');
  [x, y] = await grip();
  await swipe([x, y], [x, y + 260]);
  await sheet.waitFor({ state: 'detached' });

  // The camera, then ordinary files.
  await page.getByTestId('phone-hero').getByRole('button', { name: 'Scan a document' }).tap();
  await fits('scan');
  assert.equal(await page.getByTestId('camera-input').getAttribute('capture'), 'environment');
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Take a photo' }).tap(),
  ]);
  assert.equal(chooser.isMultiple(), false);
  await chooser.setFiles({ name: 'IMG_1.HEIC', mimeType: 'image/heic', buffer: Buffer.from('x') });
  await page.getByRole('alert').getByText(/HEIC/).waitFor();
  const [files] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose files' }).tap(),
  ]);
  await files.setFiles(['b-invoice-total-mismatch.pdf', 'a-invoice-digital.pdf'].map(sample));
  await page.getByTestId('document-screen').waitFor({ timeout: 90_000 });
  await fits('document');

  // Its parts are one tap apart, and stay under the header.
  const parts = page.getByRole('navigation', { name: 'Parts of the document' });
  await parts.getByRole('button', { name: /^Fields/ }).tap();
  await page.waitForFunction(() => {
    const top = document.getElementById('doc-fields').getBoundingClientRect().top;
    return top > 60 && top < 200;
  });
  await parts.locator('[aria-current]', { hasText: 'Fields' }).waitFor();
  await page.getByTestId('field-row').first().tap();
  await page.getByTestId('source-panel').waitFor();
  await fits('field');

  // Pinch the concept map around the point between the fingers, then drag it.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByTestId('build-map').tap();
  const canvas = page.getByTestId('graph-canvas');
  await canvas.waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1200);
  const box = await canvas.boundingBox();
  const [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2];
  const view = () =>
    page.getByTestId('graph-pan-layer').evaluate(el => {
      const pan = new DOMMatrix(getComputedStyle(el).transform);
      return { x: pan.m41, y: pan.m42, scale: new DOMMatrix(getComputedStyle(el.firstElementChild).transform).a };
    });
  const before = await view();
  const point = [cx + 60, cy - 40];
  await touch(
    Array.from({ length: 13 }, (_, i) => [
      [point[0] - 30 - i * 5, point[1]],
      [point[0] + 30 + i * 5, point[1]],
    ]),
  );
  await page.waitForTimeout(500);
  const after = await view();
  assert.ok(
    after.scale > before.scale * 2.5 && after.scale < before.scale * 3.5,
    `pinching zooms (${before.scale} to ${after.scale})`,
  );
  const under = v => [(60 - v.x) / v.scale, (-40 - v.y) / v.scale];
  under(before).forEach((v, i) =>
    assert.ok(Math.abs(v - under(after)[i]) < 4, 'the point between the fingers stays put'),
  );
  assert.equal(await sheet.count(), 0, 'pinching opens nothing');
  await swipe([box.x + 60, box.y + 90], [box.x + 160, box.y + 170]);
  await page.waitForTimeout(300);
  const moved = await view();
  assert.ok(
    Math.abs(moved.x - after.x - 100) < 12 && Math.abs(moved.y - after.y - 80) < 12,
    'one finger still drags after a pinch',
  );
  await page.getByRole('button', { name: 'Fit to screen' }).tap();
  await page.waitForTimeout(700);
  await fits('graph');
  await page.waitForTimeout(400);
  await page.getByTestId('graph-node').first().tap();
  await sheet.waitFor();
  await fits('concept');
  await sheet.getByRole('button', { name: 'Close' }).tap();
  await sheet.waitFor({ state: 'detached' });

  // The rest of the app from the tab bar and More.
  await more(/^Details/);
  await page.locator('#knowledge-check').waitFor();
  await fits('details');
  await tab('Library');
  await page.getByTestId('document-card').first().waitFor();
  assert.equal(await page.getByTestId('document-card').count(), 2);
  await fits('library');
  await more(/^Insights/);
  await page.getByTestId('review-queue').waitFor();
  await fits('insights');
  await more(/^Packets/);
  await page.getByTestId('packet-screen').waitFor();
  await fits('packets');

  // Ask: the message field stays above the tab bar and the last question is in view.
  await tab('Ask');
  await page.getByTestId('ask-input').fill('What is the invoice total?');
  await page.getByTestId('ask-send').tap();
  await page.getByTestId('ask-turn').first().waitFor();
  await fits('ask');
  const field = await page.getByTestId('ask-input').boundingBox();
  assert.ok(field.y + field.height < (await tabs.boundingBox()).y, 'the message field is above the tab bar');

  // Settings.
  await tab('More');
  await sheet.getByRole('switch', { name: /Dark mode/ }).tap();
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), true);
  await fits('more');
  await sheet.getByRole('switch', { name: /Mask personal data/ }).tap();
  await page.keyboard.press('Escape');
  await sheet.waitFor({ state: 'detached' });
  await more(/^Extract/);
  await page.getByTestId('mask-banner').waitFor();
  await fits('masked');

  // On a wide screen the same page is the desktop app.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator('header nav button', { hasText: 'Packets' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'More', exact: true }).count(), 0);
  assert.deepEqual(problems, []);
  console.log(
    'PASS: phone home, install files, tab bar, sheets, camera, document tabs, pinch and drag, ask, settings, 320 to 430 px, desktop switch.',
  );
} catch (err) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/failure.png` });
  console.error('Page problems:', problems);
  throw err;
} finally {
  await browser.close();
}
