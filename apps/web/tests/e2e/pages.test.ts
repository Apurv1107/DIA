import { test, expect } from '@playwright/test';

test.describe('Page Navigation', () => {
  test('should load home page', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('h1')).toContainText('DIA');
    await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Problems' })).toBeVisible();
  });

  test('should load login page', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('h2')).toContainText('Sign in to DIA');
  });

  test('should load register page', async ({ page }) => {
    await page.goto('/register');
    await expect(page.locator('h2')).toContainText('Create DIA Account');
  });

  test('should load problems page', async ({ page }) => {
    await page.goto('/problems');
    await expect(page.locator('h1')).toContainText('Problem Explorer');
  });

  test('should load new problem page', async ({ page }) => {
    await page.goto('/problems/new');
    await expect(page.locator('h1')).toContainText('Import Problem');
  });

  test('should load analytics page', async ({ page }) => {
    await page.goto('/analytics');
    await expect(page.locator('h1')).toContainText('Analytics');
  });

  test('should navigate between pages via navbar', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Dashboard' }).click();
    await expect(page.locator('h1')).toContainText('Dashboard');
    await page.getByRole('link', { name: 'Problems' }).click();
    await expect(page.locator('h1')).toContainText('Problem Explorer');
    await page.getByRole('link', { name: 'Dashboard' }).click();
    await expect(page.locator('h1')).toContainText('Dashboard');
  });
});
