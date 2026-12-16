import { test, expect } from '@playwright/test';

test.describe('Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    if (process.env.E2E_TEST_EMAIL && process.env.E2E_TEST_PASSWORD) {
      await page.fill('input[type="email"]', process.env.E2E_TEST_EMAIL);
      await page.fill('input[type="password"]', process.env.E2E_TEST_PASSWORD);
      await page.click('button[type="submit"]');
    } else {
      await page.getByRole('button', { name: /Demo|Explore/i }).first().click();
    }
    await page.waitForURL('**/dashboard', { timeout: 10000 });
  });

  test('should display dashboard stats', async ({ page }) => {
    await expect(page.locator('h1')).toContainText('Dashboard');
    await expect(page.locator('text=Total Problems')).toBeVisible();
    await expect(page.locator('text=AI Analyses')).toBeVisible();
    await expect(page.locator('text=Independently Solved')).toBeVisible();
    await expect(page.locator('text=Success Rate')).toBeVisible();
  });

  test('should navigate to import problem from dashboard', async ({ page }) => {
    await page.click('text=Import Problem');
    await expect(page.locator('h1')).toContainText('Import Problem');
  });

  test('should navigate to problem explorer from dashboard', async ({ page }) => {
    await page.click('text=View Problems');
    await expect(page.locator('h1')).toContainText('Problem Explorer');
  });
});
