import { expect, test } from '@playwright/test';

const sizes = [
  [1280, 650],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [960, 768],
  [800, 720],
  [390, 844],
];
const start = new Date('2026-12-21T23:59:59Z');

test('the entire home menu fits and the guest dialog supports keyboard entry and cancellation', async ({
  page,
}) => {
  await page.goto('/');
  const create = page.getByRole('button', { name: 'Create room', exact: true });
  await expect(create).toBeEnabled();
  await expect(page.getByLabel('Display name')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    const cards = await page
      .locator('.home-card')
      .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().toJSON()));
    expect(cards).toHaveLength(3);
    expect(cards[2].bottom).toBeLessThan(height);
    expect(cards[2].height / cards[0].height).toBeLessThan(0.58);
    const [w, h] = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.scrollHeight,
    ]);
    expect(w).toBeLessThanOrEqual(width);
    expect(h).toBeLessThanOrEqual(height);
  }
  await create.click();
  const dialog = page.getByRole('dialog', { name: 'Create room' });
  const field = dialog.getByLabel('Display name');
  await expect(field).toBeFocused();
  await field.fill('   ');
  await expect(dialog.getByRole('button', { name: 'Create room' })).toBeDisabled();
  await field.fill('Mira');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(create).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(field).toHaveValue('Mira');
  await field.press('Enter');
  await expect(page.getByRole('region', { name: 'Room preparation' })).toBeVisible();
});

test('only three images load, intent is delayed, and the current UTC day is fixed until reload', async ({
  page,
}) => {
  await page.clock.setFixedTime(start);
  const images: string[] = [];
  page.on('request', (r) => {
    if (r.resourceType() === 'image' && r.url().includes('/assets/home/'))
      images.push(new URL(r.url()).pathname.split('/').pop()!);
  });
  await page.goto('/');
  const cards = page.locator('.home-card');
  const current = page.locator('.home-art .visible');
  await expect(current).toHaveAttribute('src', /Renekton/);
  await expect.poll(() => images.length).toBe(3);
  expect(images.sort()).toEqual(['Ahri.webp', 'Jhin.webp', 'Renekton.webp']);
  await page.clock.setFixedTime(new Date(+start + 2000));
  await cards.nth(1).evaluate((el) => {
    el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    el.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse' }));
  });
  await page.waitForTimeout(200);
  await expect(current).toHaveAttribute('src', /Renekton/);
  await cards.nth(1).hover();
  await expect(current).toHaveAttribute('src', /Ahri/);
  await page.mouse.move(1, 1);
  await expect(current).toHaveAttribute('src', /Ahri/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await cards.nth(1).focus();
  await page.keyboard.press('Tab');
  await expect(cards.last()).toBeFocused();
  await expect(current).toHaveAttribute('src', /Jhin/);
  await expect(current).toHaveCSS('transition-duration', '0s');
  await page.reload();
  await expect(current).toHaveAttribute('src', /Darius/);
});

test('failed artwork does not replace the visible image or block navigation', async ({ page }) => {
  await page.clock.setFixedTime(start);
  await page.route('**/Ahri.webp', (r) => r.abort());
  await page.goto('/');
  const active = page.locator('.home-art .visible');
  await expect(active).toHaveAttribute('src', /Renekton/);
  const analysis = page.getByRole('link', { name: 'Open analysis' });
  await analysis.hover();
  await page.waitForTimeout(200);
  await expect(active).toHaveAttribute('src', /Renekton/);
  await analysis.click();
  await expect(page).toHaveURL(/\/analysis$/);
  await expect(page.getByRole('heading', { name: 'Draft analysis' })).toBeVisible();
  await page.goBack();
  await expect(analysis).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(/\/analysis$/);
});

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('first tap works even without any backdrop', async ({ page }) => {
    await page.route('**/assets/home/*.webp', (r) => r.abort());
    await page.goto('/');
    await page.getByRole('button', { name: 'Create room' }).tap();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Close', exact: true }).tap();
    await page.getByRole('link', { name: 'Open analysis' }).tap();
    await expect(page).toHaveURL(/\/analysis$/);
  });
});
