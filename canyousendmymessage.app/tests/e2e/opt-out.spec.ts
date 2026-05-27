import { test, expect } from '@playwright/test';

test('opt out a handle and get a restore link', async ({ page }) => {
  await page.goto('/opt-out?platform=instagram&handle=opttest');
  await page.waitForTimeout(2000);
  await page.getByRole('button', { name: 'Opt out' }).click();
  await expect(page.getByText(/won.t receive new messages/i)).toBeVisible();
  await expect(page.getByText(/opt-out\//)).toBeVisible();
});
