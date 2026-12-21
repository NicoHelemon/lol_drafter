import { expect, test, type Page } from '@playwright/test';
import { champions, initialState } from '../../src/data/provider';
import { ROLES } from '../../src/domain/types';

const desktops = [
  [1920, 1080],
  [1440, 900],
  [1366, 768],
  [1280, 650],
  [960, 768],
  [800, 720],
];

async function prepare(page: Page) {
  const state = initialState('local-player', 'Coach', 'ranked');
  state.openDraft = true;
  state.side = 'red';
  const pools = [40, 4, 5, 15, 0].map((n, i) => champions.slice(i * 10, i * 10 + n).map((c) => c.id));
  state.players.push(
    ...ROLES.map((role, i) => ({
      id: 'guest-' + i,
      name: i ? 'Player ' + i : 'A long player nickname',
      role,
      pool: pools[i],
      rank: 'Diamond III',
    })),
  );
  state.rolePools = { enemy: { Top: pools[0], Jungle: pools[1], Mid: pools[2] } };
  const room = { id: 'center', slug: 'center', version: 0, host_id: 'local-player', name: 'Friday Five', state };
  await page.goto('/');
  await page.evaluate((room) => {
    localStorage.setItem('draftroom-current', room.slug);
    localStorage.setItem('draftroom-demo', JSON.stringify(room));
  }, room);
  await page.goto('/rooms/center/setup');
  await expect(page.locator('.board-row')).toHaveCount(5);
}

test('center axis, mirrored pool order and header survive the lobby to draft transition', async ({ page }) => {
  await prepare(page);
  const header = page.locator('header');
  const geometry = async () => {
    const positions = [];
    for (const [width, height] of desktops) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => document.fonts.ready);
      await expect
        .poll(() =>
          page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]),
        )
        .toEqual([width, height]);
      positions.push(await header.boundingBox());
      const row = page.locator('.board-row').first();
      for (const team of ['ally', 'enemy']) {
        const cell = row.locator('.draft-cell.' + team);
        await expect(cell.locator('.pool-more')).toBeVisible();
        const jungle = page.locator('.board-row').nth(1).locator('.draft-cell.' + team);
        if (await jungle.locator('.lobby-seat').count()) {
          await expect(jungle.locator('.pool-option')).toHaveCount(4);
        }
        // Both a short pool and a crowded strip ending in +N sit against the outer add button.
        for (const strip of [cell, jungle]) {
          await expect.poll(() => strip.evaluate((node) => {
            const add = node.querySelector('.board-add')!.getBoundingClientRect();
            const last = node.querySelector('.pool-more') ?? node.querySelector('.pool-option:last-child');
            if (!last) return Infinity;
            const end = last.getBoundingClientRect();
            const gap = Math.max(add.left - end.right, end.left - add.right);
            return Math.abs(gap - parseFloat(getComputedStyle(node).columnGap));
          })).toBeLessThan(0.1);
        }
        // ResizeObserver reconciles capacity after the viewport has resized.
        // Wait for both the counter and the first two options to fit their strip.
        await expect(async () => {
          const centers = await cell.evaluate((node) => {
            const mid = (e: Element) => {
              const b = e.getBoundingClientRect();
              return b.x + b.width / 2;
            };
            return [
              '.board-add',
              '.pool-more',
              '.pool-option + .pool-option',
              '.pool-option',
              '.board-seat,.lobby-seat',
              '.primary-pick',
            ].flatMap((s) => {
              const el = node.querySelector(s);
              return el ? [mid(el)] : [];
            });
          });
          expect(centers).toHaveLength((await cell.locator('.primary-pick').count()) + 5);
          expect(centers).toEqual([...centers].sort((a, b) => (team === 'ally' ? a - b : b - a)));
          expect(centers.every((x) => (team === 'ally' ? x < width / 2 : x > width / 2))).toBe(true);
        }).toPass({ timeout: 5000 });
      }
    }
    return positions;
  };
  const before = await geometry();
  await page.locator('.ally .pool-more').first().click();
  await expect(page.locator('.pool-grid .pool-tile')).toHaveCount(40);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Start draft/ }).click();
  await expect(page.locator('.empty-pick')).toHaveCount(10);
  expect(await geometry()).toEqual(before);
  const primary = page.locator('.primary-pick').first();
  const box = await primary.boundingBox();
  await page.locator('.ally .pool-option .champion-choice').first().click();
  await expect(primary.locator('.tile-selected')).toBeVisible();
  expect(await primary.boundingBox()).toEqual(box);
  await page.locator('.ally .coverage>button').click();
  await expect(page.locator('.ally .coverage .board-flyout')).toContainText('interaction directions');
  await page.keyboard.press('Escape');
  await expect(page.locator('.ally .coverage>button')).toBeFocused();
});

test('touch controls keep both teams and the personal setting reachable', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true });
  try {
    await prepare(page);
    await page.getByRole('button', { name: /Start draft/ }).tap();
    await page.getByRole('button', { name: 'Draft settings' }).tap();
    const toggle = page.getByRole('checkbox', { name: 'Show best fits' });
    await toggle.uncheck();
    await page.getByRole('button', { name: 'Draft settings' }).tap();
    await expect(toggle).toBeHidden();
    await page.locator('.enemy .pool-more').first().tap();
    await expect(page.locator('.pool-grid')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  } finally {
    await page.close();
  }
});
