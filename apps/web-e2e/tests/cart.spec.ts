import { expect, test } from '@playwright/test';

test('cart shows the shop', async ({ page }) => {
  // Fails in the first attempt only, so a re-run has something to repeat
  expect(process.env.GITHUB_RUN_ATTEMPT).not.toBe('1');
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('shop');
});
