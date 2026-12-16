import { test, expect } from '@playwright/test';

test.describe('Problem Management', () => {
  test.beforeEach(async ({ page }) => {
    // Sign in first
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

  test('should create a new problem', async ({ page }) => {
    await page.goto('/problems/new');
    await page.fill('input[name="title"]', 'Test Problem');
    await page.fill('input[name="platform"]', 'LeetCode');
    await page.fill('textarea[name="description"]', 'Given an array, find the maximum subarray sum.');
    await page.selectOption('select[name="difficulty"]', 'medium');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/problems\/[0-9a-f-]{36}$/, { timeout: 15000 });
    await expect(page.locator('h1')).toContainText('Test Problem', { timeout: 15000 });
  });

  test('should list problems on the problems page', async ({ page }) => {
    await page.goto('/problems');
    await expect(page.locator('h1')).toContainText('Problem Explorer');
  });

  test('should navigate to problem detail', async ({ page }) => {
    await page.goto('/problems');
    // Check if there are any problems listed
    const problemLinks = page.locator('a[href*="/problems/"]');
    const count = await problemLinks.count();
    if (count > 0) {
      await problemLinks.first().click();
      await expect(page.locator('h1')).toBeVisible();
    } else {
      // No problems yet, that's ok
      await expect(page.locator('text=No problems yet')).toBeVisible();
    }
  });

  test('should analyze a problem with AI', async ({ page }) => {
    // First create a problem
    await page.goto('/problems/new');
    await page.fill('input[name="title"]', 'Two Sum');
    await page.fill('input[name="platform"]', 'LeetCode');
    await page.fill('textarea[name="description"]', 'Given an array of integers nums and an integer target, return indices of the two numbers that add up to target.');
    await page.selectOption('select[name="difficulty"]', 'easy');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/problems\/[0-9a-f-]{36}$/, { timeout: 15000 });

    // Now analyze it
    await page.click('text=Analyze with AI');
    await page.waitForURL('**/analyze', { timeout: 15000 });
    await expect(page.locator('h1')).toContainText('Analysis Results', { timeout: 90000 });
  });
});
