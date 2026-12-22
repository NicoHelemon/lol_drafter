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

async function prepare(page: Page, sizes = [40, 4, 5, 15, 0]) {
  const state = initialState('local-player', 'Coach', 'ranked');
  state.openDraft = true;
  state.side = 'red';
  const pools = sizes.map((n, i) => champions.slice(i * 10, i * 10 + n).map((c) => c.id));
  state.players.push(
    ...ROLES.map((role, i) => ({
      id: 'guest-' + i,
      name: i ? 'Player ' + i : 'A long player nickname',
      role,
      pool: pools[i],
      rank: 'Diamond III',
    })),
  );
  state.rolePools = { enemy: Object.fromEntries(ROLES.map((role, i) => [role, pools[i]])) };
  const room = {
    id: 'center',
    slug: 'center',
    version: 0,
    host_id: 'local-player',
    name: 'Friday Five',
    state,
  };
  await page.goto('/');
  await page.evaluate((room) => {
    localStorage.setItem('draftroom-current', room.slug);
    localStorage.setItem('draftroom-demo', JSON.stringify(room));
  }, room);
  await page.goto('/rooms/center/setup');
  await expect(page.locator('.board-row')).toHaveCount(5);
}

test('center axis, mirrored pool order and header survive the lobby to draft transition', async ({
  page,
}) => {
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
        const jungle = page
          .locator('.board-row')
          .nth(1)
          .locator('.draft-cell.' + team);
        // The first portrait stays in the same column even without a counter.
        await expect
          .poll(() =>
            cell.evaluate((node) => {
              const add = node.querySelector('.board-add')!.getBoundingClientRect();
              const more = node.querySelector('.pool-more')!.getBoundingClientRect();
              const gap = Math.max(add.left - more.right, more.left - add.right);
              return Math.abs(gap - parseFloat(getComputedStyle(node).columnGap));
            }),
          )
          .toBeLessThan(0.1);
        await expect
          .poll(async () => {
            const first = await cell.locator('.pool-option').first().boundingBox();
            const short = await jungle.locator('.pool-option').first().boundingBox();
            return Math.abs(first!.x - short!.x);
          })
          .toBeLessThan(0.1);
        if (await jungle.locator('.lobby-seat').count()) {
          const capacity = await cell.locator('.pool-option').count();
          await expect(jungle.locator('.pool-option')).toHaveCount(Math.min(4, capacity));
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

test('five to nine candidates share six slots and a fixed overflow column on both boards', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1880, height: 984 });
  await prepare(page, [9, 7, 5, 6, 8]);
  for (const phase of ['lobby', 'draft']) {
    if (phase === 'draft') {
      await page.getByRole('button', { name: /Start draft/ }).click();
      await expect(page.locator('.empty-pick')).toHaveCount(10);
    }
    for (const team of ['ally', 'enemy']) {
      const cells = page.locator('.draft-cell.' + team);
      await expect
        .poll(() =>
          cells.evaluateAll((rows) =>
            rows.map((row) => [
              row.querySelectorAll('.pool-option').length,
              row.querySelector('.pool-more')?.textContent ?? '',
            ]),
          ),
        )
        .toEqual([
          [6, '+3'],
          [6, '+1'],
          [5, ''],
          [6, ''],
          [6, '+2'],
        ]);
      const columns = await cells.evaluateAll((rows) =>
        rows.map((row) => [
          row.querySelector('.board-add')!.getBoundingClientRect().x,
          row.querySelector('.pool-more')?.getBoundingClientRect().x,
          ...Array.from(
            row.querySelectorAll('.pool-option'),
            (portrait) => portrait.getBoundingClientRect().x,
          ),
        ]),
      );
      for (const row of columns) {
        row.forEach((x, i) => {
          if (x != null) expect(x).toBeCloseTo(columns[0][i]!, 1);
        });
      }
      const jungle = cells.nth(1);
      const more = jungle.locator('.pool-more');
      await more.focus();
      await page.keyboard.press('Enter');
      await expect(jungle.locator('.pool-grid > div')).toHaveCount(7);
      await page.keyboard.press('Escape');
      await expect(more).toBeFocused();
    }
  }
});
