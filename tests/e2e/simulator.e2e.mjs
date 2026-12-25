import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';

const PORT = 4179;
const URL = `http://127.0.0.1:${PORT}`;

function assert(condition, message) {
  if (!condition) {
    throw new Error(`E2E assertion failed: ${message}`);
  }
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Retry until server is ready.
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for preview server at ${url}`);
}

const server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT)], {
  stdio: 'ignore',
});

let browser;
try {
  await waitForServer(URL);
  const systemChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const executablePath =
    existsSync(chromium.executablePath())
      ? undefined
      : existsSync(systemChrome)
        ? systemChrome
        : undefined;
  browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.getByText('Start with a clean whiteboard').waitFor({ timeout: 5000 });

  // Load URL Shortener starter and simulate
  await page.getByRole('button', { name: 'Try URL Shortener' }).click();
  await page.getByRole('button', { name: 'Simulate' }).click();
  const summary = await page.getByTestId('simulation-summary').textContent();
  assert(summary && summary.includes('Passed'), `Expected Passed summary, got: ${summary}`);

  // Wait for auto-save and verify reload persistence
  await page.waitForTimeout(600);
  const saveStatus = await page.getByTestId('save-status').textContent();
  assert(saveStatus && saveStatus.includes('Saved'), `Expected Saved status, got: ${saveStatus}`);

  await page.reload({ waitUntil: 'networkidle' });
  const nodeCount = await page.locator('[data-testid^="canvas-node-"]').count();
  assert(nodeCount >= 4, `Expected persisted nodes after reload, got ${nodeCount}`);

  // Verify dark mode toggle
  await page.getByRole('button', { name: /Switch to dark mode/i }).click();
  const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
  assert(isDark, 'Expected dark class on <html> after toggle');

  // Verify mobile viewport layout (sidebars collapsed by default)
  const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mobilePage = await mobileCtx.newPage();
  await mobilePage.goto(URL, { waitUntil: 'networkidle' });
  const paletteVisible = await mobilePage.getByLabel('Component Palette').isVisible().catch(() => false);
  assert(!paletteVisible, 'Expected palette sidebar collapsed by default on mobile');
  await mobileCtx.close();

  console.log('E2E checks passed.');
} finally {
  if (browser) {
    await browser.close();
  }
  server.kill('SIGTERM');
}
