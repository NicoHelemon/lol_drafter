import { test, expect, type Page } from '@playwright/test';
import { initialState, champions } from '../../src/data/provider';
import { advanceDraft, stage, startDraft } from '../../src/domain/progression';
import type { Room } from '../../src/domain/types';

async function open(page: Page, n = 0) {
  const state = initialState('local-player', 'Coach', 'ranked');
  state.openDraft = true;
  state.phase = 'live';
  state.rolePools = { ally: { Top: champions.slice(0, n).map((c) => c.id) }, enemy: { Support: [] } };
  const r: Room = {
    id: 'catalogue',
    slug: 'catalogue',
    name: 'Flex',
    host_id: 'local-player',
    version: 0,
    state,
  };
  await page.goto('/');
  await page.evaluate((room) => {
    localStorage.setItem('draftroom-demo', JSON.stringify(room));
    localStorage.setItem('draftroom-current', room.slug);
  }, r);
  await page.goto('/rooms/catalogue/draft');
  await expect(button(page, 'Choose Support enemy pick')).toBeEnabled();
}
const saved = (page: Page): Promise<Room> =>
  page.evaluate(() => JSON.parse(localStorage.getItem('draftroom-demo')!));
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const query = (page: Page) => page.getByLabel('Search champions');
const top = (page: Page) => page.getByRole('region', { name: 'Top ally picks', exact: true });
async function choose(page: Page, trigger: string, name: string) {
  await button(page, trigger).click();
  await query(page).fill(name);
  await query(page).press('Enter');
  await expect(page.locator('.cc-dialog')).toHaveCount(0);
}

test('off-role pick as host observer, ambiguous Enter, undo, redo and reset never prepare a candidate', async ({
  page,
}) => {
  await open(page);
  await button(page, 'Choose Support enemy pick').click();
  await expect(query(page)).toBeFocused();
  await query(page).fill('a');
  await query(page).press('Enter');
  await expect(query(page)).toHaveValue('a');
  await query(page).fill('cám illE');
  await expect(page.getByText('Other roles', { exact: true })).toBeVisible();
  await query(page).press('Enter');
  const pick = button(page, 'Pick Camille Support enemy');
  await expect(pick).toBeVisible();
  expect((await saved(page)).state.rolePools?.enemy?.Support).toEqual([]);
  await button(page, 'Undo').click();
  await expect(pick).toHaveCount(0);
  await button(page, 'Redo').click();
  await expect(pick).toBeVisible();
  await button(page, 'Reset draft').click();
  await expect(pick).toHaveCount(0);
  expect((await saved(page)).state.rolePools?.enemy?.Support).toEqual([]);
});

test('portrait replaces in one operation, closing or reselecting leaves the version untouched', async ({
  page,
}) => {
  await open(page, 5);
  const before = (await saved(page)).state.rolePools;
  await choose(page, 'Choose Top ally pick', 'Renekton');
  const version = (await saved(page)).version;
  await top(page).locator('.primary-pick .champion-choice').click();
  await expect(button(page, 'Renekton')).toContainText('Current pick');
  await page.keyboard.press('Escape');
  await choose(page, 'Pick Renekton Top ally', 'Renekton');
  expect((await saved(page)).version).toBe(version);
  await choose(page, 'Pick Renekton Top ally', 'Ornn');
  expect((await saved(page)).version).toBe(version + 1);
  await expect(top(page).locator('.tile-selected')).toHaveAttribute('data-champion', '516');
  await button(page, 'Undo').click();
  await expect(top(page).locator('.tile-selected')).toHaveAttribute('data-champion', '58');
  expect((await saved(page)).state.rolePools).toEqual(before);
});

test('multi-edit clears a successful search, retains filters and can remove a current pick from the pool', async ({
  page,
}) => {
  await open(page);
  await button(page, 'Add Top candidates').click();
  await button(page, 'Filter Top').click();
  await button(page, 'Sort alphabetically').click();
  for (const name of ['ksante', 'kaisa', 'chogath', 'leesin']) {
    await query(page).fill(name);
    await query(page).press('Enter');
    await expect(query(page)).toHaveValue('');
  }
  await expect(button(page, 'Filter Top')).toHaveAttribute('aria-pressed', 'false');
  await expect(button(page, 'Sort alphabetically')).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Done').click();
  expect((await saved(page)).state.picks.ally).toEqual([]);
  await button(page, 'Pick Lee Sin Top ally').click();
  await button(page, 'Add Top candidates').click();
  await expect(button(page, 'Lee Sin')).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Lee Sin').click();
  await expect(button(page, 'Lee Sin')).toHaveAttribute('aria-pressed', 'false');
  await expect(button(page, 'Lee Sin')).toContainText('Current pick');
  await button(page, 'Done').click();
  const { state } = await saved(page);
  expect(state.picks.ally).toEqual([{ role: 'Top', championId: '64' }]);
  expect(state.rolePools?.ally?.Top).toHaveLength(3);
});
test('dragging a direct pick does not reopen the catalogue or mutate pools', async ({ page }) => {
  await open(page);
  const before = (await saved(page)).state.rolePools;
  await choose(page, 'Choose Top ally pick', 'Gragas');
  await top(page)
    .locator('.tile-selected')
    .dragTo(page.getByRole('region', { name: 'Jungle ally picks' }));
  await expect(button(page, 'Pick Gragas Jungle ally')).toBeVisible();
  await expect(page.locator('.cc-dialog')).toHaveCount(0);
  await choose(page, 'Choose Top ally pick', 'Darius');
  expect((await saved(page)).state.rolePools).toEqual(before);
});
test.describe('touch catalogue', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('no keyboard on opening and bounded strips leave the grid usable', async ({ page }) => {
    for (const n of [0, 1, 5, 15, 25, 40]) {
      await open(page, n);
      await button(page, 'Add Top candidates').tap();
      await expect(query(page)).toBeVisible();
      await expect(query(page)).not.toBeFocused();
      await expect(page.locator('.cc-strip button')).toHaveCount(n);
      expect(
        await page
          .locator('.cc-scroll')
          .evaluate((el) => el.clientHeight > 250 && el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      await button(page, 'Done').tap();
    }
    await button(page, 'Choose Support enemy pick').tap();
    await query(page).fill('Camille');
    await button(page, 'Camille').tap();
    await expect(button(page, 'Pick Camille Support enemy')).toBeVisible();
  });
});

for (const mode of ['ranked', 'tournament'] as const)
  test(mode + ' respects turn, grouped picks and locks for direct choices', async ({ page }) => {
    let state = startDraft(initialState('local-player', 'Coach', mode));
    while (stage(state)?.kind !== 'pick') state = advanceDraft(state);
    const step = state.draftStep!;
    const room: Room = {
      id: 'guided',
      slug: 'guided',
      name: 'Guided',
      host_id: 'local-player',
      version: 0,
      state,
    };
    await page.goto('/');
    await page.evaluate((r) => {
      localStorage.setItem('draftroom-demo', JSON.stringify(r));
      localStorage.setItem('draftroom-current', r.slug);
    }, room);
    await page.goto('/rooms/guided/draft');
    await expect(button(page, 'Choose Top enemy pick')).toBeDisabled();
    await choose(page, 'Choose Top ally pick', 'Renekton');
    await expect(top(page).locator('.primary-pick .champion-choice')).toBeDisabled();
    await button(page, 'Add Top enemy candidates').click();
    await query(page).fill('darius');
    await query(page).press('Enter');
    await expect(page.locator('.cc-strip button')).toHaveCount(1);
    await button(page, 'Done').click();
    expect((await saved(page)).state.picks.enemy).toEqual([]);
    await choose(page, 'Choose Support enemy pick', 'Camille');
    expect((await saved(page)).state.draftStep).toBe(step + 1);
    await choose(page, 'Choose Top enemy pick', 'Ornn');
    expect((await saved(page)).state.draftStep).toBe(step + 2);
    await expect(button(page, 'Choose Mid ally pick')).toBeEnabled();
  });

test('pool inspection leaves the entire grid accessible at 800px and returns keyboard focus', async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 720 });
  await open(page, 40);
  const more = page.locator('.pool-more').first();
  const grid = page.locator('.pool-grid');
  await more.hover();
  await expect(grid).toBeVisible();
  await grid.locator('.draft-champion-tile').first().hover();
  const tip = page.locator('.contribution-tooltip');
  await expect(tip.locator('.contribution-row')).toHaveCount(5);
  const g = (await grid.boundingBox())!,
    t = (await tip.boundingBox())!;
  expect(g.x + g.width).toBeLessThanOrEqual(t.x);
  expect(t.x + t.width).toBeLessThanOrEqual(800);
  await more.click();
  await page.mouse.move(0, 0);
  await expect(grid).toHaveAttribute('data-mode', 'pinned');
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();
  await expect(tip).toHaveCount(0);
  await more.press('Enter');
  await expect(grid.locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();
  await more.click();
  await page.locator('h1').first().click();
  await expect(grid).toHaveCount(0);
});

test('shared history respects confirmations, the catalogue and reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 6);
  await page.locator('.ally .pool-option .champion-choice').first().click();
  const back = button(page, 'Back to lobby');
  await expect(button(page, 'Undo')).toBeEnabled();
  await back.click();
  const modal = page.getByRole('alertdialog');
  await expect(modal.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await expect(modal).toHaveCSS('animation-name', 'none');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Escape');
  await expect(back).toBeFocused();
  await button(page, 'Add Top candidates').click();
  await query(page).fill('ali');
  await page.keyboard.press('Meta+z');
  await page.keyboard.press('Escape');
  await expect(page.locator('.tile-selected')).toHaveCount(1);
  for (const [undo, redo] of [
    ['Meta+z', 'Meta+Shift+z'],
    ['Control+z', 'Control+Shift+z'],
    ['Control+z', 'Control+y'],
  ]) {
    await page.keyboard.press(undo);
    await expect(page.locator('.tile-selected')).toHaveCount(0);
    await page.keyboard.press(redo);
    await expect(page.locator('.tile-selected')).toHaveCount(1);
  }
});
