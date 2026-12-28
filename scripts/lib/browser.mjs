// Playwright is not a project dependency: use a local install, else the global one.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';

export async function loadChromium() {
  try {
    return (await import('playwright')).chromium;
  } catch {
    const globalRoot = execSync('npm root -g').toString().trim();
    return createRequire(`${globalRoot}/`)('playwright').chromium;
  }
}

/**
 * Launch options shared by every browser check. DOXENTRA_BROWSER_EXECUTABLE
 * points at an installed Chrome/Chromium when Playwright's own download is not
 * available (CI images, sandboxes, Windows with only Chrome).
 */
export function launchOptions(extra = {}) {
  const windowsChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const executablePath =
    process.env.DOXENTRA_BROWSER_EXECUTABLE || (existsSync(windowsChrome) ? windowsChrome : undefined);
  return { headless: true, ...(executablePath ? { executablePath } : {}), ...extra };
}

/**
 * Collects console errors, page errors and failed requests of a page.
 * `expected` lists console messages that a check deliberately provokes
 * (e.g. the browser logging an expected 422 response).
 */
export function watchPage(page, label = () => '', expected = []) {
  const problems = [];
  page.on('console', m => {
    if (m.type() === 'error' && !expected.some(re => re.test(m.text())))
      problems.push(`[console] ${label()} ${m.text()}`);
  });
  page.on('pageerror', e => problems.push(`[pageerror] ${label()} ${e.message}`));
  page.on('requestfailed', r => {
    const url = r.url();
    // Fonts are optional (offline sandboxes block Google Fonts).
    if (!/fonts\.(googleapis|gstatic)\.com/.test(url))
      problems.push(`[requestfailed] ${label()} ${url} ${r.failure()?.errorText}`);
  });
  page.on('response', r => {
    if (r.status() >= 500) problems.push(`[http ${r.status()}] ${label()} ${r.url()}`);
  });
  return problems;
}
