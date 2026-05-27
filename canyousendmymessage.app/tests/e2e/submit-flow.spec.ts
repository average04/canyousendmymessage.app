import { test, expect } from '@playwright/test';

test('submit a message, see status page', async ({ page }) => {
  await page.goto('/send');
  await page.fill('textarea', 'a heartfelt test message');
  await page.fill('input[placeholder="@handle"]', 'testhandle');

  // Wait for Turnstile to render its iframe; for the test site key the token resolves
  // automatically. If it doesn't resolve within timeout, the button stays disabled.
  await page.waitForTimeout(2000);
  const button = page.getByRole('button', { name: /Submit for review/ });
  await expect(button).toBeEnabled({ timeout: 10_000 });

  await button.click();

  // We land on /m/<slug>?token=<token>
  await page.waitForURL(/\/m\/[a-z0-9]{8}\?token=/);
  await expect(page.getByText(/Status:/)).toBeVisible();
});
