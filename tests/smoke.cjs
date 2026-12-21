// Run with Node and Playwright. All inputs are synthetic, with a 48 h D4–D5 gap.
// node tests/smoke.cjs <output-directory> [input-directory]
'use strict';

const assert = require('node:assert/strict');
const { mkdir, readFile, stat } = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const app = pathToFileURL(path.join(root, 'dist', 'LUAD-Organoid-3.8.1.html')).href;
const days = ['01', '02', '03', '04', '06', '07', '08'];
const folder = process.argv[3] ? path.resolve(process.argv[3]) : path.join(root, 'examples');
const images = days.map((_, i) => path.join(folder, `D${i + 1}.png`));

async function exercise(page, output) {
  const files = page.locator('#xFiles');
  const go = page.locator('#xGo');
  const save = page.locator('#xSave');
  const info = page.locator('#xInfo');
  const results = page.locator('#xResult .result');
  const scales = page.locator('#xGrid input[type=number]');
  const times = page.locator('#xGrid input[type=text]');
  const idle = () => page.locator('#workspace:not([inert])').waitFor({ state: 'attached', timeout: 180_000 });

  // The app reports rejected inputs both in its status line and in the console.
  const unexpected = [];
  let expected;
  page.on('console', msg => {
    if (msg.type() === 'error' && !expected?.test(msg.text())) unexpected.push(msg.text());
  });
  async function reject(action, reason) {
    expected = reason;
    try {
      await action();
      await idle();
      assert.match(await info.innerText(), reason);
      assert.ok(await save.isDisabled(), 'An invalid input must invalidate the export');
      assert.equal(await results.count(), 0);
    } finally {
      expected = undefined;
    }
  }

  await page.goto(app);
  assert.equal(await page.locator('#xSide').inputValue(), '500');
  assert.equal(await page.locator('#xFilter').inputValue(), 'complete');
  await reject(() => files.setInputFiles(images.slice(1)), /exactly 7 images/);

  // Give two files identical bytes but different names to test content checks.
  const inputs = await Promise.all(images.map(async file => ({
    name: path.basename(file), mimeType: 'image/png', buffer: await readFile(file),
  })));
  inputs[6].buffer = inputs[0].buffer;
  await reject(() => files.setInputFiles(inputs), /Duplicate files/);

  await files.setInputFiles([...images].reverse());
  await idle();
  assert.ok(await go.isEnabled(), await info.innerText());
  assert.equal(await scales.count(), 7);
  assert.equal(await times.count(), 7);
  const names = await page.locator('#xGrid .cell span[title]').allTextContents();
  assert.deepEqual(names, images.map(file => path.basename(file)));
  await reject(() => go.click(), /positive pixel size/);
  for (let i = 0; i < 7; i++) await scales.nth(i).fill('2');
  await scales.last().fill('1.9');
  await reject(() => go.click(), /Physical dimensions|aspect ratios/);
  await scales.last().fill('2');
  await times.first().fill('2026-01-02T09:00:00');
  await times.nth(1).fill('2026-01-01T09:00:00');
  await reject(() => go.click(), /acquisition times|chronological order/);
  for (const [i, day] of days.entries()) await times.nth(i).fill(`2026-01-${day}T09:00:00`);

  for (const method of ['outer', 'star']) {
    await page.locator('#xMethod').selectOption(method);
    assert.ok(await save.isDisabled(), 'Switching methods must invalidate the export');
    await go.click();
    await idle();
    const status = await info.innerText();
    assert.match(status, method === 'outer' ? /Outer-edge fit/ : /StarDist/);
    assert.ok(await save.isEnabled(), status);
    // Optional stress fixtures can yield no readable tracks. Keep the audit ZIP.
    if (!process.argv[3]) assert.ok(await results.count() > 0, status);
    if (await results.count() > 0) {
      const first = results.first();
      assert.equal(await first.locator(':scope > .grid7 > .cell').count(), 7);
      assert.ok(await first.locator('svg').isVisible(), 'Expected a selected trajectory with a chart');
      if (method === 'outer') {
        await first.locator('details summary').click();
        assert.equal(await first.locator('details[open] canvas').count(), 14);
        await first.screenshot({ path: path.join(output, 'preview.png'), animations: 'disabled' });
      }
    }
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 90_000 }),
      save.click(),
    ]);
    const file = path.join(output, method + '.zip');
    await download.saveAs(file);
    await idle();
    assert.ok((await stat(file)).size > 0);
    console.log(status);
  }
  assert.deepEqual(unexpected, [], 'Unexpected browser console errors');
}

async function main() {
  assert.ok(process.argv[2], 'Usage: node tests/smoke.cjs <output-directory> [input-directory]');
  const output = path.resolve(process.argv[2]);
  await mkdir(output, { recursive: true });
  const executablePath = process.env.LUAD_ORGANOID_BROWSER;
  const browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'msedge' });
  try {
    const context = await browser.newContext({
      viewport: { width: 1560, height: 1080 }, deviceScaleFactor: 1,
      acceptDownloads: true, serviceWorkers: 'block', offline: true,
    });
    const network = [];
    const errors = [];
    context.on('request', request => {
      if (/^(https?|wss?):/i.test(request.url())) network.push(request.url());
    });
    context.on('page', page => {
      page.on('websocket', socket => network.push(socket.url()));
      page.on('pageerror', error => errors.push(error.message));
    });
    await exercise(await context.newPage(), output);
    await context.close();
    assert.deepEqual(network, [], 'Unexpected network requests');
    assert.deepEqual(errors, [], 'Uncaught browser errors');
    console.log('Passed offline UI checks, input guards and both ZIP downloads.');
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
