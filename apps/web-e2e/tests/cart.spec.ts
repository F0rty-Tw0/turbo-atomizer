import { expect, test } from '@playwright/test';

test('cart shows the shop', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('shop');
});
