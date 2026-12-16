import { test, expect } from '@playwright/test';

test.describe('Analytics', () => {
  test.beforeEach(async ({ page }) => {
    const email = process.env.E2E_TEST_EMAIL;
    const password = process.env.E2E_TEST_PASSWORD;
    await page.goto('/login');
    if (email && password) {
      await page.fill('input[type="email"]', email);
      await page.fill('input[type="password"]', password);
      await page.click('button[type="submit"]');
    } else {
      await page.getByRole('button', { name: /Demo|Explore/i }).first().click();
    }
    await page.waitForURL('**/dashboard', { timeout: 10000 });
  });

  test('should load analytics page', async ({ page }) => {
    await page.goto('/analytics');
    await expect(page.locator('h1')).toContainText('Analytics');
    await expect(page.locator('text=Total Problems')).toBeVisible({ timeout: 20000 });
    await expect(page.locator('text=AI Analyses')).toBeVisible();
    await expect(page.locator('text=Total Solutions')).toBeVisible();
    await expect(page.locator('text=Success Rate')).toBeVisible();
  });

  test('should navigate back to dashboard from analytics', async ({ page }) => {
    await page.goto('/analytics');
    await page.click('text=Back to Dashboard');
    await expect(page.locator('h1')).toContainText('Dashboard');
  });
});
