import {decide} from './confirm';
import { createGuestRoom } from './create-room';
import { expect, test, type Page } from '@playwright/test';
import { ROLES } from '../../src/domain/types';
import { roleName } from '../../src/domain/roles';
import { champions } from '../../src/data/provider';
import type { ScoutLibrary } from '../../src/lib/scouting';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const load = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('draftroom-scout-library')!) as ScoutLibrary);
const tab = (page: Page, label: string) =>
  page.getByRole('tab', { name: new RegExp('^' + label + ' ') }).click();
const write = (page: Page, l: ScoutLibrary) =>
  page.evaluate((value) => localStorage.setItem('draftroom-scout-library', JSON.stringify(value)), l);

test('scout a complete roster in context, edit a profile, return to a pending Tournament import', async ({
  page,
}) => {
  test.setTimeout(100000);
  const btn = (label: string) => button(page, label);
  await page.goto('/library');
  await tab(page, 'Teams');
  await btn('Create your first team').click();
  await page.getByLabel('Team name').fill('Jura Gaming');
  await expect(btn('Save team')).toBeEnabled();
  for (const [i, r] of ROLES.entries()) {
    const role = roleName(r);
    await tab(page, role);
    if (i) {
      await expect(page.getByRole('option', { name: 'Scout Top' })).toHaveCount(0);
      await btn('Create player').click();
      await btn('Cancel').click();
      await expect(page.getByLabel('Team name')).toHaveValue('Jura Gaming');
    }
    await page.getByRole('combobox').fill('Scout ' + role);
    await btn('Create player').click();
    await expect(page.getByLabel('Main role', { exact: true })).toHaveValue(r);
    await expect(page.getByLabel('Player name')).toHaveValue('Scout ' + role);
    await expect(btn('Filter ' + role)).toHaveAttribute('aria-pressed', 'true');
    await btn('Filter ' + role).click();
    await btn(['Renekton', 'Lee Sin', 'Ahri', 'Jhin', 'Leona'][i]).click();
    await btn('Save player').click();
    await expect(page.getByRole('tab', { name: role + ' Scout ' + role })).toBeVisible();
  }
  await btn('Save team').click();
  await expect(btn('Edit team Jura Gaming')).toBeVisible();
  await tab(page, 'Players');
  await page.getByLabel('Filter main role').selectOption('Top');
  await page.getByLabel('Search library').fill('Jura');
  await btn('Edit player Scout Top').click();
  await expect(btn('Delete player')).toBeEnabled();
  await expect(page.locator('.lib-delete')).toContainText('Jura Gaming');
  await btn('Filter Top').click();
  await btn('Darius').click();
  await btn('Edit Jungle pool').click();
  await expect(page.getByLabel('Main role', { exact: true })).toHaveValue('Top');
  await btn('Save player').click();
  await expect(page.getByLabel('Search library')).toHaveValue('Jura');
  await tab(page, 'Teams');
  await expect(page.locator('.lib-slot').first().locator('.portrait')).toHaveCount(2);
  await btn('Close library').click();
  await createGuestRoom(page, 'Scout');
  await page.getByRole('radio', { name: 'Tournament' }).click();
  const url = page.url();
  await btn('Import enemy team').click();
  await page.getByLabel('Search teams').fill('Jura');
  await btn('Open library').click();
  await btn('Edit team Jura Gaming').click();
  await page.getByLabel('Team name').fill('Temporary change');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Team name')).toHaveValue('Temporary change');
  await expect(page.getByLabel('Team name')).toBeFocused();
  await page.keyboard.press('Escape');
  await decide(page, 'Discard changes');
  await expect(btn('Edit team Jura Gaming')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Search teams')).toHaveValue('Jura');
  expect(page.url()).toBe(url);
  await page.locator('.import-result').click();
  await page.locator('.draft-cell.enemy .pool-tile[data-hint=Darius]').hover();
  await btn('Remove Darius from Top enemy pool').click();
  await expect(btn('Remove Darius from Top enemy pool')).toHaveCount(0);
  expect((await load(page)).players.find((p) => p.name === 'Scout Top')?.role_pools.Top).toEqual([
    '58',
    '122',
  ]);
});

test('100 players, shared memberships, role-specific pools, scroll restoration and conflicts', async ({
  page,
}) => {
  await page.goto('/library');
  const players = Array.from({ length: 100 }, (_, i) => ({
    id: 'p' + i,
    name: 'Player ' + i,
    rank: null,
    version: 1,
    main_role: 'Top' as const,
    role_pools: {
      Top: champions.slice(0, 42).map((c) => c.id),
      Jungle: ['64'],
      Mid: [],
      ADC: [],
      Support: [],
    },
  }));
  const teams = Array.from({ length: 20 }, (_, i) => ({
    id: 't' + i,
    name: 'Roster ' + i,
    version: 1,
    roster: { Top: 'p1', Jungle: 'p0', Mid: 'p2', ADC: 'p3', Support: 'p4' },
  }));
  await write(page, { players, teams });
  await page.reload();
  await expect(page.locator('.player-card')).toHaveCount(100);
  await page.getByLabel('Filter team').selectOption('t1');
  await expect(page.locator('.player-card')).toHaveCount(5);
  await page.locator('.lib-members button').first().hover();
  await expect(page.locator('.lib-pop:popover-open')).toContainText('Roster 19');
  await page.getByLabel('Filter team').selectOption('all');
  await button(page, 'Edit player Player 1').click();
  await page.getByLabel('Player name').fill('Updated');
  await button(page, 'Save player').click();
  await expect(button(page, 'Edit player Updated')).toBeVisible();
  await tab(page, 'Teams');
  await expect(page.locator('.lib-card')).toHaveCount(20);
  await expect(page.locator('.lib-card').filter({ hasText: 'Updated' })).toHaveCount(20);
  await expect(page.locator('.lib-slot').nth(1).locator('.portrait')).toHaveAttribute('src', /LeeSin/i);
  await tab(page, 'Players');
  const item = button(page, 'Edit player Player 80');
  await item.scrollIntoViewIfNeeded();
  const scroll = page.locator('.lib-scroll');
  const y = await scroll.evaluate((e) => e.scrollTop);
  await item.click();
  await expect(page.locator('.lib-role[data-active=true] .lib-tiles button')).toHaveCount(42);
  await page.locator('.lib-role[data-active=true] .lib-tiles button').last().click();
  await expect(page.locator('.lib-role[data-active=true] .lib-tiles button')).toHaveCount(41);
  await page.getByLabel('Rank', { exact: true }).selectOption('Master');
  await page.goBack(); await decide(page, 'Cancel');
  await expect(page.getByLabel('Rank', { exact: true })).toHaveValue('Master');
  players[80].version++;
  await write(page, { players, teams });
  await button(page, 'Save player').click();
  await expect(page.getByRole('alert')).toContainText('Conflict');
  await expect(page.getByLabel('Rank', { exact: true })).toHaveValue('Master');
  await button(page, 'Cancel').click(); await decide(page, 'Discard changes');
  await expect(scroll).toBeVisible();
  await expect.poll(() => scroll.evaluate((e) => e.scrollTop)).toBe(y);
});

test('player saved separately survives abandoned team, allows empty pools and deletion', async ({ page }) => {
  const btn = (name: string) => button(page, name);
  await page.goto('/library');
  await tab(page, 'Teams');
  await btn('Create your first team').click();
  await btn('Create player').click();
  await page.getByLabel('Player name').fill('Solo');
  await page.getByLabel('Main role', { exact: true }).selectOption('Mid');
  await btn('Save player').click();
  await expect(btn('Save team')).toBeDisabled();
  await btn('Cancel').click(); await decide(page, 'Discard changes');
  await tab(page, 'Players');
  await btn('Edit player Solo').click();
  await expect(page.getByLabel('Main role', { exact: true })).toHaveValue('Mid');
  await btn('Delete player').click(); await decide(page, 'Delete player');
  await expect(btn('Create your first player')).toBeVisible();
});

test('set five pools, replace an off-role player and delete only the team', async ({ page }) => {
  const btn = (name: string) => button(page, name);
  const players = Array.from({ length: 30 }, (_, i) => ({
    id: 'p' + i,
    name: 'Member ' + i,
    rank: null,
    version: 1,
    main_role: 'Top' as const,
    role_pools: { Top: [], Jungle: [], Mid: [], ADC: [], Support: [] },
  }));
  await page.goto('/library');
  await write(page, {
    players,
    teams: [
      {
        id: 't',
        name: 'Friday',
        roster: { Top: 'p0', Jungle: 'p1', Mid: 'p2', ADC: 'p3', Support: 'p4' },
        version: 1,
      },
    ],
  });
  await page.reload();
  await expect(page.locator('.player-card')).toHaveCount(30);
  await btn('Edit player Member 5').click();
  for (const r of ROLES) {
    const label = roleName(r);
    await btn('Edit ' + label + ' pool').click();
    await btn('Filter ' + label).click();
    await btn('Aatrox').click();
  }
  await btn('Remove Aatrox from Mid').click();
  await btn('Save player').click();
  await tab(page, 'Teams');
  await btn('Edit team Friday').click();
  await tab(page, 'Jungle');
  await page.getByRole('option', { name: 'Member 5', exact: true }).click();
  await btn('Save team').click();
  await expect(btn('Edit team Friday')).toBeVisible();
  await expect(page.locator('.lib-slot').nth(1)).toContainText('Member 5');
  await expect(page.locator('.lib-slot').nth(1).locator('.portrait')).toHaveAttribute('src', /Aatrox/);
  await btn('Edit team Friday').click();
  await btn('Delete team').click(); await decide(page, 'Delete team');
  await expect(btn('Create your first team')).toBeVisible();
  const saved = await load(page);
  expect(saved.players).toHaveLength(30);
  expect(saved.players.find((p) => p.id === 'p5')?.role_pools.Mid).toEqual([]);
});

test('empty team, gradual scouting, stale deletion confirmation and independent lobby copy',async({page})=>{
 const btn=(name:string)=>button(page,name);
 await page.goto('/library');
 await tab(page,'Teams');
 await btn('Create your first team').click();
 await page.getByLabel('Team name').fill('Future');
 await btn('Save team').click();
 await expect(page.locator('.lib-card')).toContainText('0/5 players');
 await expect(page.locator('.lib-slot')).toHaveCount(5);
 await btn('New team').click();
 await page.getByLabel('Team name').fill('Partial');
 await btn('Create player').click();
 await page.getByLabel('Player name').fill('Scout');
 await btn('Save player').click();
 await expect(page.locator('.lib-roster')).toContainText('1/5 players');
 await btn('Save team').click();
 await btn('Edit team Partial').click();
 await btn('Remove Top player').click();
 await btn('Cancel').click(); await decide(page, 'Discard changes');
 await btn('Close library').click();
 await createGuestRoom(page, 'Coach');
 await page.getByRole('radio',{name:'Tournament'}).click();
 await btn('Import enemy team').click();
 await expect(page.locator('.import-result').first()).toBeDisabled();
 await expect(page.locator('.import-result').first()).toContainText('No players added yet');
 await page.locator('.import-result').last().click();
 await expect(page.locator('.draft-cell.enemy').first()).toContainText('Scout');
 await btn('Import enemy team').click();
 await btn('Open library').click();
 await tab(page,'Players');
 await btn('Edit player Scout').click();
 await btn('Delete player').click();
 const modal=page.locator('.lib-confirm');
 await expect(modal).toContainText('Partial');
 await modal.getByText('Cancel').click();
 await btn('Delete player').click();
 const current=await load(page);
 current.teams.find(t=>t.name==='Partial')!.version++;
 await write(page,current);
 await modal.getByText('Delete player').click();
 await expect(page.getByRole('alert')).toContainText('Conflict');
 await expect(page.getByLabel('Player name')).toHaveValue('Scout');
 await btn('Reload').click();
 await btn('Edit player Scout').click();
 await btn('Delete player').click();
 await modal.getByText('Delete player').click();
 await btn('Back to import').click();
 await expect(page.locator('.import-result:disabled')).toHaveCount(2);
 await btn('Close import').click();
 await expect(page.locator('.draft-cell.enemy').first()).toContainText('Scout');
 expect((await load(page)).teams.find(t=>t.name==='Partial')).toMatchObject({version:3,roster:{Top:null}});
});
