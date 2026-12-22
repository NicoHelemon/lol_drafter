import { test, expect, type Page } from '@playwright/test';
import { createGuestRoom } from './create-room';
import { decide } from './confirm';

const shortcut = (page: Page) => page.getByRole('link', { name: 'Return to room', exact: true });
const home = (page: Page) => page.getByRole('link', { name: 'Draftroom', exact: true }).click();

test('the logo keeps the host and role and all three workspaces can reopen the room', async ({ page }) => {
  await page.goto('/');
  await expect(shortcut(page)).toHaveCount(0);
  await createGuestRoom(page, 'Nico');
  await page
    .getByRole('group', { name: 'Top role', exact: true })
    .getByRole('button', { name: 'Join', exact: true })
    .click();
  const stored = () =>
    page.evaluate(() => {
      const room = JSON.parse(localStorage.getItem('draftroom-demo')!);
      return JSON.stringify([room.id, room.state.players, room.state.rolePools]);
    });
  await expect.poll(stored).toContain('"role":"Top"');
  const before = await stored();
  await home(page);
  await expect(shortcut(page)).toHaveAttribute('href', '/rooms/nicos-room/setup');
  await page.reload();
  await expect(shortcut(page)).toBeVisible();
  await expect(page).toHaveURL('/');
  await page.getByRole('button', { name: 'Library', exact: true }).click();
  await page.getByRole('button', { name: 'Create your first player', exact: true }).click();
  await page.getByLabel('Player name', { exact: true }).fill('Keep me');
  await shortcut(page).click();
  await decide(page, 'Cancel');
  await expect(page.getByLabel('Player name', { exact: true })).toHaveValue('Keep me');
  await shortcut(page).click();
  await decide(page, 'Discard changes');
  await page.getByRole('button', { name: 'Start draft' }).waitFor();
  expect(await stored()).toBe(before);
  await page.getByRole('button', { name: 'Start draft' }).click();
  await expect(page).toHaveURL(/\/draft$/);
  await home(page);
  await expect(shortcut(page)).toHaveAttribute('href', '/rooms/nicos-room/draft');
  await page.goto('/analysis');
  await shortcut(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Draft board', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Draft board', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Leave room' }).click();
  await decide(page, 'Leave room');
  await expect(page).toHaveURL('/');
  await expect(shortcut(page)).toHaveCount(0);
});

test('replacing the local room takes explicit consent, including when the host is alone', async ({
  page,
}) => {
  await page.goto('/');
  await createGuestRoom(page, 'First');
  await home(page);
  await expect(shortcut(page)).toBeVisible();
  await createGuestRoom(page, 'Next');
  await expect(page.getByRole('alertdialog')).toContainText('last participant');
  await decide(page, 'Cancel');
  await page.keyboard.press('Escape');
  await expect(shortcut(page)).toHaveAttribute('href', '/rooms/firsts-room/setup');
  await createGuestRoom(page, 'Next');
  await decide(page, 'Leave and create room');
  await expect(page).toHaveURL(/\/rooms\/nexts-room\/setup$/);
});

test('mobile shortcut follows another tab starting the draft or leaving, without redirecting home', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  try {
    const board = await context.newPage();
    await board.goto('/');
    await createGuestRoom(board, 'Sam');
    await board.getByRole('button', { name: 'Start draft' }).waitFor();
    const other = await context.newPage();
    for (const path of ['/library', '/analysis', '/']) {
      await other.goto(path);
      await expect(shortcut(other)).toBeInViewport();
      expect(await other.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    }
    await board.getByRole('button', { name: 'Start draft' }).click();
    await expect(shortcut(other)).toHaveAttribute('href', '/rooms/sams-room/draft');
    await expect(other).toHaveURL('/');
    await shortcut(other).tap();
    await expect(other.getByRole('heading', { name: 'Draft board' })).toBeVisible();
    await home(other);
    await expect(shortcut(other)).toBeVisible();
    await board.getByRole('button', { name: 'Leave room' }).click();
    await decide(board, 'Leave room');
    await expect(shortcut(other)).toHaveCount(0);
  } finally {
    await context.close();
  }
});
