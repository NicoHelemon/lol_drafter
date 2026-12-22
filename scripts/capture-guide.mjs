// Requires a running Draftroom server. Output is for review only.
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const url = new URL('/guide', process.env.GUIDE_ORIGIN || 'http://localhost:5173');
const directory = process.argv[2] || 'test-results/guide';
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (/\/(rest|auth|realtime)\/v1/.test(r.url())) errors.push('Unexpected backend request');
  });
  async function shot(name, fullPage = false) {
    await page.mouse.move(2, 3);
    await page.evaluate(async () => {
      await document.fonts.ready;
      const video = document.querySelector('video');
      if (video) {
        const cover = new Image();
        cover.src = video.poster;
        await cover.decode();
      }
      await Promise.all(
        Array.from(document.images)
          .filter((img) => !img.closest('dialog, details:not([open])') && img.getClientRects().length)
          .map((img) => img.decode()),
      );
    });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name);
    await page.screenshot({ path: join(directory, name + '.png'), animations: 'disabled', fullPage });
  }
  async function article(id) {
    await page.goto(url.href + '#' + id);
    await page.locator('.navlist a[aria-current][href="#' + id + '"]').waitFor({ state: 'attached' });
  }
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  for (const [width, height] of [
    [1366, 768],
    [1920, 1080],
    [1440, 900],
    [1280, 650],
    [960, 768],
    [800, 720],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(url.href);
    await page.locator('.overview').waitFor();
    await shot('overview' + width, width < 1000);
    await article('pick');
    await shot('guide' + width);
  }
  await click('Contents');
  await shot('drawer');
  await page.keyboard.press('Escape');
  await article('individual');
  await shot('illustrated-mobile', true);
  await page.setViewportSize({ width: 1366, height: 768 });
  await article('pick');
  await click('Live draft');
  await shot('collapsed');
  await page.keyboard.press('/');
  await page.keyboard.type('ban');
  await page.getByRole('option').first().waitFor();
  await shot('results');
  await page.keyboard.press('Escape');
  for (const id of ['moves', 'swaps', 'screenshot', 'find', 'compare', 'ban']) {
    await article(id);
    await shot(id);
  }
  await article('account');
  await shot('simple');
  await article('analysis');
  await shot('illustrated', true);
  await article('simulation');
  await page.locator('summary').last().click();
  await shot('statistics', true);
  await article('pick');
  await click('Play video');
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 6.1);
  await page.evaluate(() => document.querySelector('video').pause());
  await shot('playing');
  await page.getByText('Try on the board').click();
  await page.locator('.draft-cell').first().waitFor();
  await shot('practice');
  await click('Choose Support enemy pick');
  await page.getByLabel('Search champions').fill('ksante');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^K.Sante$/ })
    .waitFor();
  await shot('practice-search');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^K.Sante$/ })
    .click();
  await page.locator('.enemy .primary-pick [data-champion="897"]').waitFor();
  await shot('practice-end');
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('practice-mobile', true);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
