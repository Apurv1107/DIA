import { test, expect } from '@playwright/test';

test.describe("V4.0 — 3-Theme Pink & Black Rosé'n Pine, User-Kernel Code Editor, Blur Reveal & Harmonized UI", () => {
  test("should switch across all 3 co-existing themes (Rust Arena, Oxide Vellum, Rosé'n Pine) and persist across reload", async ({
    page,
  }) => {
    await page.goto('/');

    // 1. Default Rust Arena
    await expect(page.locator('html')).toHaveAttribute('data-dia-theme', 'arena');

    // 2. Switch to Rosé'n Pine (Pink & Black)
    const rpBtn = page.getByTestId('theme-rose-pine');
    await expect(rpBtn).toBeVisible();
    await rpBtn.click();

    await expect(page.locator('html')).toHaveClass(/theme-rose-pine/);
    await expect(page.locator('html')).toHaveAttribute('data-dia-theme', 'rose-pine');

    // Verify pink accent token is live
    const accent = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--dia-accent').trim()
    );
    expect(accent.toLowerCase()).toBe('#ff6ba9');

    // Reload and confirm zero reset / persistence
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/theme-rose-pine/);

    // 3. Toggle to Vellum Light and back to Arena Dark
    const toggle = page.getByTestId('theme-toggle');
    await toggle.click();
    await expect(page.locator('html')).toHaveClass(/theme-vellum/);
    await toggle.click();
    await expect(page.locator('html')).not.toHaveClass(/theme-vellum/);
    await expect(page.locator('html')).not.toHaveClass(/theme-rose-pine/);
  });

  test('should run JavaScript & GDScript natively in user browser CPU worker via /playground menu link', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Code Editor' }).first().click();
    await page.waitForURL('**/playground', { timeout: 15000 });

    const editor = page.getByTestId('code-editor-workspace');
    await expect(editor).toBeVisible();

    const langSelect = page.getByTestId('editor-language-select');
    // Confirm all required languages exist in selector
    for (const lang of ['cpp', 'python', 'c', 'java', 'javascript', 'typescript', 'rust', 'gdscript']) {
      await expect(langSelect.locator(`option[value="${lang}"]`)).toHaveCount(1);
    }

    // Run JavaScript in Browser CPU Web Worker
    await langSelect.selectOption('javascript');
    await page.getByTestId('run-code-btn').click();
    await expect(page.getByTestId('code-runner-output')).toContainText('Indices: [0,1]', {
      timeout: 15000,
    });
    await expect(editor).toContainText('Browser CPU');

    // Switch to GDScript and execute in Browser CPU Worker
    await langSelect.selectOption('gdscript');
    await page.getByTestId('run-code-btn').click();
    await expect(page.getByTestId('code-runner-output')).toContainText('GDScript Kadane best: 6', {
      timeout: 15000,
    });
  });

  test('should render Practice Mode Code Editor on problem screen and protect 3-stage solutions behind blur shield until user clicks Reveal', async ({
    page,
  }) => {
    test.setTimeout(120000);

    await page.goto('/login');
    if (process.env.E2E_TEST_EMAIL && process.env.E2E_TEST_PASSWORD) {
      await page.fill('input[type="email"]', process.env.E2E_TEST_EMAIL);
      await page.fill('input[type="password"]', process.env.E2E_TEST_PASSWORD);
      await page.click('button[type="submit"]');
    } else {
      await page.getByRole('button', { name: /Demo|Explore/i }).first().click();
    }
    await page.waitForURL('**/dashboard', { timeout: 15000 });

    // Create problem & trigger analysis
    await page.goto('/problems/new');
    await page.fill('input[name="title"]', 'V4 Blur & Editor Test - Two Sum');
    await page.fill('input[name="platform"]', 'leetcode');
    await page.fill(
      'textarea[name="description"]',
      'Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.'
    );
    await page.selectOption('select[name="difficulty"]', 'easy');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/problems\/[0-9a-f-]{36}$/, { timeout: 15000 });

    // Practice Mode Editor should be immediately visible on the problem screen!
    const editor = page.getByTestId('code-editor-workspace');
    await expect(editor).toBeVisible();
    await page.getByTestId('editor-language-select').selectOption('javascript');
    await page.getByTestId('run-code-btn').click();
    await expect(page.getByTestId('code-runner-output')).toContainText('Indices: [0,1]', {
      timeout: 15000,
    });

    // Run full AI Analysis
    await page.click('button:has-text("Run Full AI Analysis")');
    await page.waitForURL(/\/problems\/[0-9a-f-]{36}\/analyze/, { timeout: 15000 });

    // Wait for BlurredSolutionExplorer on /analyze
    const explorer = page.getByTestId('blurred-solution-explorer');
    await expect(explorer).toBeVisible({ timeout: 90000 });

    // Default active stage starts BLURRED with Reveal shield
    const revealBtn = explorer.getByTestId('reveal-code-btn');
    await expect(revealBtn).toBeVisible();

    await revealBtn.click();
    // Now Re-Blur toggle appears & blur class is removed
    const reblurBtn = explorer.getByTestId('reblur-code-btn');
    await expect(reblurBtn).toBeVisible();

    // Re-Blur again
    await reblurBtn.click();
    await expect(explorer.getByTestId('reveal-code-btn')).toBeVisible();
  });

  test('should render all harmonized subpages with MotionCard surfaces and zero uncaught page errors', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/login');
    if (process.env.E2E_TEST_EMAIL && process.env.E2E_TEST_PASSWORD) {
      await page.fill('input[type="email"]', process.env.E2E_TEST_EMAIL);
      await page.fill('input[type="password"]', process.env.E2E_TEST_PASSWORD);
      await page.click('button[type="submit"]');
    } else {
      await page.getByRole('button', { name: /Demo|Explore/i }).first().click();
    }
    await page.waitForURL('**/dashboard', { timeout: 15000 });

    // Activate Rosé'n Pine theme and verify harmony across all harmonized routes
    await page.getByTestId('theme-rose-pine').click();

    for (const route of ['/dashboard', '/problems', '/problems/new', '/platforms', '/revisions', '/analytics', '/playground']) {
      await page.goto(route);
      await expect(page.locator('.dia-motion-card').first()).toBeVisible({ timeout: 15000 });
    }

    expect(pageErrors).toEqual([]);
  });
});
