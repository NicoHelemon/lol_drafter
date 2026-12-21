import { expect, type Page } from '@playwright/test';

export async function decide(page: Page, action: string) {
  const modal = page.getByRole('alertdialog');
  await expect(modal).toBeVisible();
  await modal.getByRole('button', { name: action, exact: true }).click();
  await expect(modal).toHaveCount(0);
}
