import { expect } from '@playwright/test';
export async function selectZone(page, number = 1) {
  await page.getByRole('button', { name: /Elegir zona en lista/ }).click();
  await page.getByRole('button', { name: new RegExp('^Zona ' + number + ',') }).click();
  await expect(page.getByRole('heading', { name: 'Zona ' + number, exact: true })).toBeVisible();
}
