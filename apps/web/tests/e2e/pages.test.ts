import { test, expect } from '@playwright/test';

test.describe('Page Navigation', () => {
  test('should load home page', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('h1')).toContainText('DIA');
    await expect(page.getByRole('link', { name: 'Sign in' }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Create account' })).toBeVisible();
  });

  test('should load login page', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('h1')).toContainText('Sign in to DIA');
  });

  test('should load register page', async ({ page }) => {
    await page.goto('/register');
    await expect(page.locator('h1')).toContainText('Create DIA Account');
  });

  test('should load problems page', async ({ page }) => {
    await page.goto('/problems');
    await expect(page.locator('h1')).toContainText(/Problem Explorer|Sign in to view your Problem Explorer/);
  });

  test('should load new problem page', async ({ page }) => {
    await page.goto('/problems/new');
    await expect(page.locator('h1')).toContainText(/Import Problem|Sign in to Import Problems/);
  });

  test('should load analytics page', async ({ page }) => {
    await page.goto('/analytics');
    await expect(page.locator('h1')).toContainText(/Analytics|Sign in to view your Mastery Analytics/);
  });

  test('should navigate between pages via navbar', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[type="email"]', 'demo@example.com');
    await page.fill('input[type="password"]', 'password123');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/dashboard', { timeout: 10000 });
    await page.getByRole('link', { name: 'Problems', exact: true }).click();
    await expect(page.locator('h1')).toContainText('Problem Explorer');
    await page.getByRole('link', { name: 'Revisions', exact: true }).click();
    await expect(page.locator('h1')).toContainText('Spaced-Repetition Queue');
    await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
    await expect(page.locator('h1')).toContainText('Dashboard');
  });
});
