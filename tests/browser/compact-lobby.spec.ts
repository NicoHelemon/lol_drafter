import {decide} from './confirm';
import { expect, test, type Page } from '@playwright/test';
import { initialState, champions } from '../../src/data/provider';
import { ROLES, type State } from '../../src/domain/types';
import { selectMode } from './lobby-mode';

const ids = champions.slice(0, 25).map((c) => c.id);
const current = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('draftroom-demo')!).state as State);
async function lobby(page: Page) {
  const state = initialState('local-player', 'Coach', 'tournament');
  state.openDraft = true;
  state.rolePools = {
    ally: Object.fromEntries(ROLES.map((role, i) => [role, ids.slice(0, [25, 1, 3, 8, 15][i])])),
    enemy: { Top: ids.slice(0, 15) },
  };
  state.lineupTeams = { enemy: { id: 'team1', name: 'Prepared rivals' } };
  state.lineups = {
    enemy: {
      Top: { id: 'test', name: 'An unusually long player name', main_role: 'Top', rank: 'Emerald III' },
    },
  };
  const room = {
    id: 'lobby',
    slug: 'lobby',
    state,
    version: 0,
    host_id: 'local-player',
    name: 'Friday Five',
  };
  await page.goto('/');
  await page.evaluate((r) => {
    localStorage.setItem('draftroom-demo', JSON.stringify(r));
    localStorage.setItem('draftroom-current', r.slug);
  }, room);
  await page.goto('/rooms/lobby/setup');
  await expect(page.locator('.board-row')).toHaveCount(5);
}

test('all six mode and side combinations preserve preparation and keep rows in place', async ({ page }) => {
  await lobby(page);
  await expect(page.locator('.team-caption h3')).toHaveText(['Allies', 'Enemies']);
  await expect(page.locator('.team-caption h3 svg')).toHaveCount(0);
  const first = page.locator('.board-row').first(),
    enemy = first.locator('.enemy');
  const before = await current(page);
  const y = (await first.boundingBox())!.y;
  for (const mode of ['open', 'ranked', 'tournament', 'ranked', 'open'] as const) {
    await selectMode(page, mode);
    for (const side of ['red', 'blue']) {
      await page.getByRole('button', { name: new RegExp(side + ' side', 'i') }).click();
      await expect(page.locator('.lobby-team.ally')).toHaveAttribute('data-side', side);
      await expect(page.locator('.lobby-team.enemy')).not.toHaveAttribute('data-side', side);
      await expect(page.locator('.board-row')).toHaveCount(5);
      expect((await first.boundingBox())!.y).toBeCloseTo(y, 0);
      await expect(page.locator('.ranked-lock')).toHaveCount(mode === 'ranked' ? 1 : 0);
      if (mode === 'ranked') {
        await expect(page.locator('.waiting-slots')).toHaveCount(5);
        await expect(page.locator('.ranked-lock title')).toHaveText(/preserved but won't be used/);
      }
      await expect(enemy.locator('.imported-player')).toHaveCount(mode === 'ranked' ? 0 : 1);
      await expect(page.locator('.lobby-team.ally small')).toHaveCount(mode === 'open' ? 0 : 1);
      const now = await current(page);
      expect(now.rolePools).toEqual(before.rolePools);
      expect(now.lineups).toEqual(before.lineups);
    }
  }
  await selectMode(page, 'ranked');
  await page.getByRole('button', { name: /Start draft/ }).click();
  const top = page.locator('.draft-page .draft-cell.enemy').first();
  await expect(top).toBeVisible();
  await expect(top).not.toContainText('An unusually long player name');
  await expect(page.locator('.enemy .team-summary')).not.toContainText('Prepared rivals');
  await page.getByRole('button', { name: 'Add Mid enemy candidates' }).click();
  await page.getByRole('button', { name: 'Ahri', exact: true }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  expect((await current(page)).rankedEnemyPools?.Mid).toEqual(['103']);
  await page.reload();
  await expect(page.locator('.draft-page')).toBeVisible();
  await page.getByRole('button', { name: 'Back to lobby' }).click();
  await selectMode(page, 'open');
  await expect(enemy.locator('.imported-player')).toContainText('An unusually long player name');
  expect((await current(page)).rolePools).toEqual(before.rolePools);
});

test('large pools stay in one row and expose an editable, pinnable grid', async ({ page }) => {
  await lobby(page);
  const top = page.locator('.draft-cell.ally').first();
  for (const [width, height] of [
    [1280, 650],
    [1366, 768],
    [1440, 900],
    [1920, 1080],
    [960, 768],
    [800, 720],
  ]) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() =>
        page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]),
      )
      .toEqual([width, height]);
    const heights = await page.locator('.board-row').evaluateAll((rows) => rows.map((r) => r.clientHeight));
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1);
  }
  const more = top.locator('.pool-more'),
    grid = top.locator('.pool-grid');
  await more.hover();
  await expect(grid.locator('.pool-tile')).toHaveCount(25);
  await more.click();
  await page.mouse.move(2, 2);
  const last = grid.locator('.pool-tile').last();
  await last.click();
  await expect(grid.locator('.pool-tile')).toHaveCount(25);
  await last.hover();
  await last.getByRole('button').click();
  await expect(grid.locator('.pool-tile')).toHaveCount(24);
  expect((await current(page)).rolePools?.ally?.Top).toEqual(ids.slice(0, -1));
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();
  await expect(page.locator('.tile-score,.swap-indicator,.best-fit-mark')).toHaveCount(0);
});

test('role drag uses the join and observer paths, including after a free role move', async ({ page }) => {
  await lobby(page);
  const seats = page.locator('.draft-cell.ally');
  await seats.first().getByRole('button', { name: 'Join', exact: true }).click();
  await seats.first().locator('.drag-grip').dragTo(seats.nth(1));
  await expect(seats.nth(1)).toContainText('Coach');
  await seats.nth(1).locator('.drag-grip').dragTo(page.locator('.lobby-observers'));
  await expect(page.locator('.lobby-observers')).toContainText('Coach');
  expect((await current(page)).players[0].role).toBeNull();
});

test.describe('touch lobby', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('opens a pool and catalogue, switches side and reaches the last role', async ({ page }) => {
    await lobby(page);
    await page.getByRole('radio', { name: 'Tournament' }).tap();
    await page.getByRole('button', { name: 'Red side' }).tap();
    const top = page.locator('.draft-cell.ally').first();
    await top.locator('.pool-more').tap();
    await expect(top.locator('.pool-grid')).toBeVisible();
    await page.locator('.brand').scrollIntoViewIfNeeded();
    await page.getByRole('heading', { name: 'Lobby' }).tap();
    await expect(top.locator('.pool-grid')).toHaveCount(0);
    await top.locator('.board-add').tap();
    await page.getByRole('button', { name: 'Close', exact: true }).tap();
    await page.locator('.draft-cell.ally').last().getByRole('button', { name: 'Join', exact: true }).tap();
    expect((await current(page)).players[0].role).toBe('Support');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});

test('two imported teams, profile edits and repeated games keep the library separate', async ({ page }) => {
  await lobby(page);
  await page.evaluate((roles) => {
    const players = roles.map((role, i) => ({
      id: '00000000-0000-4000-8000-00000000000' + i,
      name: 'Scout ' + role,
      rank: 'Gold I',
      main_role: role,
      version: 1,
      role_pools: { Top: ['58'], Jungle: ['64'], Mid: ['103'], ADC: ['202'], Support: ['89'] },
    }));
    const roster = Object.fromEntries(players.map((p) => [p.main_role, p.id]));
    localStorage.setItem(
      'draftroom-scout-library',
      JSON.stringify({
        players,
        teams: [{ id: '00000000-0000-4000-8000-000000000006', name: 'Falcons', roster, version: 1 }],
      }),
    );
  }, ROLES);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const library = () => page.evaluate(() => localStorage.getItem('draftroom-scout-library'));
  const original = await library();
  for (const team of ['ally', 'enemy']) {
    await button('Import ' + team + ' team').click();
    await page.locator('.import-result').click();
    await expect(page.locator('.draft-cell.' + team + ' .imported-player')).toHaveCount(5);
  }
  await button('Add champion to Top enemy pool').click();
  await page.getByRole('textbox', { name: 'Search champions' }).fill('Darius');
  await button('Darius').click();
  await page.keyboard.press('Escape');
  await expect(button('Add champion to Top enemy pool')).toBeFocused();
  await button('Red side').click();
  const prepared = await current(page);
  expect(prepared.rolePools?.enemy?.Top).toEqual(['58', '122']);
  const start = page.getByRole('button', { name: /Start draft/ });
  await start.click();
  await button('Ban 1 ally').click();
  for (const name of ['Akali', 'Akshan']) {
    await page.getByRole('textbox', { name: 'Search champions' }).fill(name);
    await button(name).click();
  }
  await page.keyboard.press('Escape');
  await button('Pick Renekton Top ally').click();
  await button('Pick Darius Top enemy').click();
  await button('Reset draft').click();
  const reset = await current(page);
  expect(reset.lineups).toEqual(prepared.lineups);
  expect(reset.rolePools).toEqual(prepared.rolePools);
  expect(reset.bans).toEqual(prepared.bans);
  expect(reset.picks).toEqual(prepared.picks);
  expect(reset.side).toBe('red');
  await button('Pick Renekton Top ally').click();
  await button('Back to lobby').click(); await decide(page, 'Back to lobby');
  await expect(start).toBeVisible();
  const returned = await current(page);
  expect(returned.picks).toEqual(prepared.picks);
  expect(returned.lineups).toEqual(prepared.lineups);
  expect(returned.rolePools).toEqual(prepared.rolePools);
  await button('Blue side').click();
  await selectMode(page, 'tournament');
  await start.click();
  await expect(page.locator('.draft-page.side-blue')).toBeVisible();
  await button('Leave room').click(); await decide(page, 'Leave room');
  await expect(button('Create room')).toBeVisible();
  expect(await library()).toEqual(original);
});
