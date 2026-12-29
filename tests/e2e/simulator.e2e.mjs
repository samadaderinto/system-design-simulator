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
  await page.getByRole('button',{name:'New design'}).click();
  await page.getByLabel('Search components').fill('Redis');
  await page.getByRole('button',{name:/Redis Cache/}).waitFor();
  assert(!await page.getByRole('button',{name:/Load Balancer/}).count(),'Search should filter components');
  await page.getByLabel('Search components').clear();
  await page.getByText('Start with a clean whiteboard').waitFor({ timeout: 5000 });

  // Load URL Shortener starter and simulate
  await page.getByRole('button', { name: 'Try URL Shortener' }).click();
  await page.getByRole('button', { name: 'Simulate' }).click();
  const summary = await page.getByTestId('simulation-summary').textContent();
  assert(summary && summary.includes('Passed'), `Expected Passed summary, got: ${summary}`);

  const lab = page.getByRole('dialog', { name: 'Learning lab' });
  const labButton = name => lab.getByRole('button', { name, exact: true });
  for (const width of [390, 820, 1440]) {
    await page.setViewportSize({width, height: 850});
    await page.getByRole('button',{name:'Learning lab'}).click();
    await labButton('Requests').click();
    await labButton('Send request').click();
    await lab.getByText('MISS',{exact:true}).waitFor();
    await labButton('Send request').click();
    await lab.getByText('HIT',{exact:true}).waitFor();
    await labButton('Timeline').click();
    await labButton('Next step').click();
    await lab.getByText(/1s · Baseline/).waitFor();
    await labButton('Play').click();
    await lab.getByText(/2s · Baseline/).waitFor();
    await labButton('Pause').click();
    await labButton('Rewind').click();
    await lab.getByText(/0s · Baseline/).waitFor();
    await labButton('Playgrounds').click();
    await labButton('Insert / update').click();
    await labButton('Read key').click();
    await lab.getByRole('status').filter({hasText:'Ada'}).waitFor();
    for (const topic of ['Consistent hashing','CAP & partitions','Raft elections','Load balancing','Rate limiting','Saga transactions','Bloom filter','Cache eviction','Event streams']) {
      await lab.getByLabel('Playground',{exact:true}).selectOption({label:topic});
      if (width === 1440) {
        const act = async (...actions) => { for (const name of actions) await labButton(name).click(); };
        const check = async text => lab.getByText(text).first().waitFor({ timeout: 4000 });
        switch(topic) {
          case 'Consistent hashing': await act('Remove D'); await check('0 of 24 keys'); break;
          case 'CAP & partitions': await act('Partition network','Write version'); await check('No quorum'); break;
          case 'Raft elections': await act('Start election'); await check('majority elected'); break;
          case 'Load balancing': await act('Connect','Connect'); await check('A → server 2'); break;
          case 'Rate limiting': await act(...Array(5).fill('Request')); await check('429 · limited'); break;
          case 'Saga transactions': await act('Fail shipping',...Array(4).fill('Next action')); await check('Released stock'); break;
          case 'Bloom filter': await act('Add key','Probe'); await check('confirmed'); break;
          case 'Cache eviction':
            for(const key of 'ABCAD') { await lab.getByLabel('Key or event').fill(key); await act('Access'); }
            await check('evicted B'); break;
        }
      }
      assert(await lab.locator('.labBody').evaluate(el=>el.scrollWidth<=el.clientWidth+1), 'Overflow '+topic+' at '+width);
    }
    await labButton('Publish event').click();
    await labButton('Consume').click();
    await lab.getByText(/Delivered #0/).waitFor();
    await labButton('Explain').click();
    await lab.getByText('Without this component').waitFor();
    await labButton('Challenges').click();
    await lab.getByText(/Level 1 ·/).waitFor();
    await labButton('Versions').click();
    await lab.getByLabel('Version name').fill('Snapshot '+width);
    await labButton('Save snapshot').click();
    await lab.getByText('Before / after').waitFor();
    await labButton('Close learning lab').click();
  }
  await page.setViewportSize({width:1440,height:900});
  // Wait for auto-save and verify reload persistence
  await page.waitForTimeout(600);
  const saveStatus = await page.getByTestId('save-status').textContent();
  assert(saveStatus && saveStatus.includes('Saved'), `Expected Saved status, got: ${saveStatus}`);

  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button',{name:'Open URL Shortener'}).click();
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
  assert(await mobilePage.locator('.starters button svg').count() === 4, 'Expected four template icons');
  assert(await mobilePage.locator('.library').evaluate(el=>el.scrollWidth===el.clientWidth),'Home overflow');
  await mobilePage.getByRole('button',{name:'New design'}).click();
  await mobilePage.getByLabel('Diagram title').fill('Mobile');
  await mobilePage.getByRole('button',{name:'Home',exact:true}).click();
  await mobilePage.getByRole('button',{name:'Open Mobile'}).click();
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
