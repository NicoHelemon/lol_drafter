import type { Page } from '@playwright/test';

export async function createGuestRoom(page: Page, name: string) {
  await page.getByRole('button', { name: 'Create room', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Create room' });
  await dialog.getByLabel('Display name').fill(name);
  await dialog.getByRole('button', { name: 'Create room' }).click();
}
