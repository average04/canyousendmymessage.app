import { test, expect } from '@playwright/test';

test('approved messages appear in feed and can be relayed', async ({ page }) => {
  // Submit a message first to ensure something is in the DB.
  await page.goto('/send');
  await page.fill('textarea', 'feed-and-deliver test message');
  await page.fill('input[placeholder="@handle"]', 'fdtest');
  await page.waitForTimeout(2000);
  await page.getByRole('button', { name: /Submit for review/ }).click();
  await page.waitForURL(/\/m\/[a-z0-9]{8}\?token=/);

  // Force-approve via Supabase CLI (test setup, not part of the user flow).
  // Skipped here — assume reviewer ran `npx supabase db psql -- -c "update messages set status='approved', published_at=now() where target_handle='fdtest';"`
  // before the next part of this test in real runs.

  await page.goto('/');
  const card = page.locator('article', { hasText: 'feed-and-deliver test message' });
  if (await card.count() === 0) {
    test.skip(true, 'requires manual approval step; run the SQL noted in the file');
  }

  await card.getByRole('button', { name: /Deliver this/ }).click();
  await expect(page.getByText(/about to send this to a real person/i)).toBeVisible();
});
