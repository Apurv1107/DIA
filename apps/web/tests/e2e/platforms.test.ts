import { test, expect } from '@playwright/test';

test.describe('Phase A — 1-Click Connect, Social OAuth & Multi-Platform Catalog', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('button:has-text("Continue with Google")')).toBeVisible();
    await expect(page.locator('button:has-text("Continue with GitHub")')).toBeVisible();
    if (process.env.E2E_TEST_EMAIL && process.env.E2E_TEST_PASSWORD) {
      await page.fill('input[type="email"]', process.env.E2E_TEST_EMAIL);
      await page.fill('input[type="password"]', process.env.E2E_TEST_PASSWORD);
      await page.click('button[type="submit"]');
    } else {
      await page.getByRole('button', { name: /Demo|Explore/i }).first().click();
    }
    await page.waitForURL('**/dashboard', { timeout: 15000 });
  });

  test('should connect Codeforces handle cleanly without bio-token nag and support 1-Click Hub + Social OAuth UI', async ({
    page,
  }) => {
    await page.getByRole('link', { name: 'Platforms', exact: true }).click();
    await expect(page.locator('h1')).toContainText('Connected Accounts');

    const hub = page.getByTestId('one-click-connect-hub');
    await expect(hub).toContainText('Connect GitHub');
    await expect(hub).toContainText('Connect Google');
    await expect(hub).toContainText('Connect Codeforces');
    await expect(hub).not.toContainText('Connect LinkedIn');

    const cfInput = page.locator('input[name="codeforces_handle"]');
    await cfInput.fill('tourist');

    const cfCard = cfInput.locator('xpath=ancestor::div[contains(@class, "rounded-xl")]');
    await cfCard.locator('button', { hasText: /Connect|Update/ }).click();

    await expect(cfCard).toContainText('@tourist', { timeout: 20000 });
    await expect(cfCard).toContainText('Rating:', { timeout: 20000 });
    await expect(cfCard).toContainText(/Connected ✓|Verified ✓/, { timeout: 20000 });
  });

  test('should browse live GFG catalog, import question, and show Submit + Official Sync UI', async ({
    page,
  }) => {
    await page.goto('/problems/new');
    await expect(page.locator('h1')).toContainText('Import Problem');

    await page.click('button:has-text("Browse Live Questions")');
    await expect(page.locator('h2')).toContainText('Live Multi-Platform Question Explorer');

    await page.click('button:has-text("gfg")');
    await expect(page.locator('span:text-is("gfg")').first()).toBeVisible({ timeout: 20000 });
    const loadBtn = page.locator('button:has-text("Load Question")').first();
    await expect(loadBtn).toBeVisible({ timeout: 20000 });
    await loadBtn.click();

    await expect(page.locator('input[name="platform"]')).toHaveValue('gfg', { timeout: 20000 });
    await expect(page.locator('input[name="title"]')).not.toHaveValue('');

    await page.click('button[type="submit"]');
    await page.waitForURL(/\/problems\/[0-9a-f-]{36}$/, { timeout: 15000 });
    await expect(page.locator('button:has-text("Submit on gfg")')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('text=Official gfg Sync')).toBeVisible();
  });
});
