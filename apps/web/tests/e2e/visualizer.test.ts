import { test, expect } from '@playwright/test';

test.describe('Phase B — Interactive Algorithm Visual Simulator', () => {
  test('should launch interactive Graph simulator and step through states', async ({ page }) => {
    await page.goto('/login');
    if (process.env.E2E_TEST_EMAIL && process.env.E2E_TEST_PASSWORD) {
      await page.fill('input[type="email"]', process.env.E2E_TEST_EMAIL);
      await page.fill('input[type="password"]', process.env.E2E_TEST_PASSWORD);
      await page.click('button[type="submit"]');
    } else {
      await page.getByRole('button', { name: /Demo|Explore/i }).first().click();
    }
    await page.waitForURL('**/dashboard', { timeout: 15000 });

    // Create a Graph BFS/Dijkstra problem
    await page.goto('/problems/new');
    await page.fill('input[name="title"]', 'Shortest Path in Weighted Graph');
    await page.fill('input[name="platform"]', 'leetcode');
    await page.fill(
      'textarea[name="description"]',
      'Given a directed weighted graph with n=4 nodes and edges [[0,1,4],[0,2,1],[2,1,2],[1,3,1]], find the shortest path from node 0 to node 3 using Dijkstra algorithm.'
    );
    await page.selectOption('select[name="difficulty"]', 'medium');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/problems\/[0-9a-f-]{36}$/, { timeout: 15000 });

    // Launch Interactive Simulator
    await page.click('button:has-text("Launch Interactive Simulator")');
    const viz = page.getByTestId('algorithm-visualizer');
    await expect(viz).toBeVisible({ timeout: 90000 });
    await expect(viz).toContainText('Step 1 of');
    await expect(viz.locator('svg circle').first()).toBeVisible();

    // Step forward interactively
    await viz.locator('button:has-text("Next")').click();
    await expect(viz).toContainText('Step 2 of');
  });
});
