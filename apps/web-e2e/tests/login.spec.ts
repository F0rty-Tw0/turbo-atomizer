import { expect, test } from '@playwright/test';

test('login shows the shop', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('shop');
});
