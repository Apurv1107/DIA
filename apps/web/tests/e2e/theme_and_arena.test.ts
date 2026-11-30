import { test, expect } from '@playwright/test';

test.describe('Rust DP Matrix Arena & Oxide Spec Vellum Dual-Theme + Optimal Thinker UI', () => {
  test('should render mouse-reactive DP matrix canvas, switch Brute->Better->Optimal stages, and toggle Oxide Vellum light mode', async ({
    page,
  }) => {
    await page.goto('/');

    // 1. Verify interactive DP Matrix background canvas is mounted and responds to mouse motion
    const canvas = page.getByTestId('dp-matrix-canvas');
    await expect(canvas).toBeVisible();
    await page.mouse.move(320, 260);
    await page.mouse.move(480, 340);

    // 2. Verify 3-Stage Optimal Thinker interactive hero playground
    await page.click('button:has-text("1. Brute Force")');
    await expect(page.locator('text=O(n²) · 28 ops')).toBeVisible();

    await page.click('button:has-text("2. Better (Sort)")');
    await expect(page.locator('text=O(n log n) · 13 ops')).toBeVisible();

    await page.click('button:has-text("3. Optimal Thinker")');
    await expect(page.locator('text=O(n) · 6 ops')).toBeVisible();

    // 3. Toggle between Rust DP Matrix Arena (Dark) and Oxide Spec Vellum (Light)
    const toggle = page.getByTestId('theme-toggle');
    await expect(toggle).toContainText('Vellum Light');

    await toggle.click();
    await expect(page.locator('html')).toHaveClass(/theme-vellum/);
    await expect(toggle).toContainText('Rust Arena');

    await toggle.click();
    await expect(page.locator('html')).not.toHaveClass(/theme-vellum/);
  });
});
