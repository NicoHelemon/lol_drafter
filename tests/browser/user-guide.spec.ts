import { videos } from '../../src/guide/videos';
import { articles } from '../../src/guide/search';
import { createGuestRoom } from './create-room';
import { test, expect } from '@playwright/test';

test('guide opens beside home, lobby and draft without changing the active room', async ({
  page,
  context,
}) => {
  const media: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/guide/') && !r.url().includes('/src/')) media.push(r.url());
  });
  await page.goto('/');
  async function openGuide(id = '') {
    const url = page.url(),
      before = await page.evaluate(() => ({
        room: localStorage.getItem('draftroom-demo'),
        current: localStorage.getItem('draftroom-current'),
      }));
    const popup = context.waitForEvent('page');
    await page
      .locator('header')
      .getByRole('link', { name: /^User guide/ })
      .click();
    const guide = await popup;
    await expect(guide).toHaveURL(new RegExp('/guide' + (id ? '#' + id : '') + '$'));
    await expect(guide.locator('h1')).toHaveText(
      id ? articles.find((item) => item.id === id)!.title : 'Overview',
    );
    await expect(page).toHaveURL(url);
    expect(
      await page.evaluate(() => ({
        room: localStorage.getItem('draftroom-demo'),
        current: localStorage.getItem('draftroom-current'),
      })),
    ).toEqual(before);
    await guide.close();
  }
  await openGuide();
  await createGuestRoom(page, 'Guide check');
  await expect(page.getByRole('heading', { name: 'Ally team', exact: true })).toBeVisible();
  await openGuide('room');
  await page.getByRole('button', { name: 'Start draft' }).click();
  await expect(page.getByRole('heading', { name: 'Draft board', exact: true })).toBeVisible();
  await openGuide('pick');
  expect(media).toEqual([]);
});

test('sign-in keeps guide access and preserves an unfinished sign-in form', async ({ page, context }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Account access' });
  await dialog.getByLabel('Login name or email').fill('unfinished_login');
  const popup = context.waitForEvent('page');
  await dialog.getByRole('link', { name: /^User guide/ }).click();
  const guide = await popup;
  await expect(guide.getByRole('navigation', { name: 'Guide chapters' })).toBeVisible();
  await expect(dialog.getByLabel('Login name or email')).toHaveValue('unfinished_login');
  await guide.close();
});

test('mobile contents, links, history, keyboard search and refresh', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/guide');
  const nav = page.getByRole('navigation', { name: 'Guide chapters' });
  await expect(nav).toBeHidden();
  await page.getByRole('button', { name: 'Contents' }).click();
  await nav.getByRole('button', { name: 'Scores & stats' }).click();
  await nav.getByRole('link', { name: 'Draft advantage' }).click();
  await expect(nav).toBeHidden();
  await expect(page).toHaveURL(/#scores$/);
  await page.reload();
  await expect(page.locator('h1')).toHaveText('What does the number between the teams mean?');
  await page.locator('.related a').first().click();
  await expect(page).toHaveURL(/#individual$/);
  await page.goBack();
  await expect(page.locator('h1')).toContainText('between the teams');
  await page.goForward();
  await expect(page.locator('h1')).toContainText('rank higher');
  await page.keyboard.press('/');
  const input = page.getByRole('combobox');
  await expect(input).toBeFocused();
  await input.fill('zzzz');
  await expect(page.getByText(/No matching questions/)).toBeVisible();
  await input.fill('invite');
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(page).toHaveURL(/#shared$/);
  await expect(page.locator('h1')).toBeFocused();
  await page.keyboard.press('/');
  await input.fill('Monte-Carlo');
  await input.press('Enter');
  await page.locator('summary').last().click();
  await expect(page.locator('details[open]')).toContainText('mirror');
  await page.keyboard.press('/');
  await input.fill('pick');
  await input.press('Escape');
  await expect(page.getByRole('listbox')).toBeHidden();
});
test('every article fits mobile and every screenshot loads and enlarges', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/guide');
  for (const item of articles) {
    await page.evaluate((id) => {
      location.hash = id;
    }, item.id);
    await expect(page.locator('h1')).toHaveText(item.title);
    if (item.image) {
      if (item.video) await page.locator('summary').first().click();
      const image = page.locator('.shot img');
      await image.scrollIntoViewIfNeeded();
      await image.evaluate((el: HTMLImageElement) => el.decode());
      await image.click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), item.id).toBe(true);
  }
  await page.goto('/guide#pool');
  await page.getByRole('button', { name: 'Enlarge screenshot' }).click();
  await page.mouse.click(2, 2);
  await expect(page.getByRole('dialog')).toBeHidden();
});
test('video waits for a gesture, seeks directly to steps and leaves with the article', async ({ page }) => {
  const loads: string[] = [];
  page.on('request', (r) => {
    if (/\.(webm|mp4)$/.test(r.url())) loads.push(r.url());
  });
  await page.goto('/guide');
  await expect(page.locator('h1')).toHaveText('Overview');
  await expect(page.locator('.overview small')).toHaveCount(6);
  await expect(page.locator('video')).toHaveCount(0);
  await page.locator('.overview [href="#pick"]').click();
  const video = page.locator('video');
  await expect(video).toBeVisible();
  expect(loads).toEqual([]);
  await page.getByRole('button', { name: /Play step 3/ }).click();
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(6);
  await video.evaluate((el: HTMLVideoElement) => el.pause());
  await expect(video).toHaveJSProperty('controls', true);
  await page.getByRole('button', { name: /Play step 1/ }).click();
  await expect(video).toHaveJSProperty('paused', false);
  expect(await video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeLessThan(4);
  await page.locator('.related a').first().click();
  await expect(video).toHaveCount(0);
});
test('the guide loads no media in other workspaces and fits the review viewports', async ({ page }) => {
  const loads: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/guide/') && !r.url().includes('/src/')) loads.push(r.url());
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Create room' }).first().waitFor();
  await page.goto('/analysis');
  await page.getByText('Draft analysis', { exact: true }).first().waitFor();
  expect(loads).toEqual([]);
  await page.goto('/guide#draft');
  await page.getByRole('button', { name: 'Live draft' }).click();
  await page.keyboard.press('/');
  await page.getByRole('combobox').fill('ksante');
  await page.keyboard.press('Enter');
  await expect(page.locator('.navlist a[aria-current]')).toHaveText('Picks outside your pool');
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1366, 768],
    [1280, 650],
    [960, 768],
    [800, 720],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole('button', { name: 'Play video' })).toBeInViewport();
    await page.locator('.guide-title').click();
    await expect(page.locator('.overview')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.goBack();
    await expect(page.locator('video')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('each guide video seeks independently on touch and only the portrait offers practice', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true });
  try {
    await page.goto('/guide');
    for (const a of articles) {
      if (!a.video) continue;
      const clip = videos[a.video];
      await page.locator('.overview [href="#' + a.id + '"]').tap();
      const video = page.locator('video');
      await expect(video).toHaveAttribute('preload', 'none');
      await expect(video).toHaveAttribute('aria-label', clip.description);
      await expect(page.locator('a[href="#practice"]')).toHaveCount(clip.practice ? 1 : 0);
      const steps = page.locator('button.step');
      await expect(steps).toHaveCount(clip.steps.length);
      for (let i = clip.steps.length - 1; i >= 0; i--) {
        await steps.nth(i).tap();
        await expect(steps.nth(i)).toHaveAttribute('aria-current', 'step');
        await video.evaluate((v: HTMLVideoElement) => v.pause());
        const result = await video.evaluate((v: HTMLVideoElement) => [v.currentTime, v.duration]);
        expect(result[0]).toBeGreaterThanOrEqual(clip.steps[i][0] - 0.05);
        expect(result[1]).toBeCloseTo(clip.duration, 1);
      }
      await page.locator('.guide-title').tap();
    }
  } finally {
    await page.close();
  }
});
