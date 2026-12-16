import { test, expect } from '@playwright/test';

test.describe('Phase C & Phase D — DIA Pulse Audio Explainer & Public Recruiter Portfolio', () => {
  test('Phase C: should generate 2-speaker Neural TTS dialogue and sync transcript clicks with visualizer steps', async ({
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

    await page.goto('/problems/new');
    await page.fill('input[name="title"]', 'Container With Most Water');
    await page.fill('input[name="platform"]', 'leetcode');
    await page.fill(
      'textarea[name="description"]',
      'Given an integer array height of length n, find two lines that together with the x-axis form a container holding the most water using left and right two pointers.'
    );
    await page.selectOption('select[name="difficulty"]', 'medium');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/problems\/[0-9a-f-]{36}$/, { timeout: 15000 });

    // Trigger 1-click 90s Audio + Visual Walkthrough
    await page.click('button:has-text("90s Audio + Visual Walkthrough")');

    const viz = page.getByTestId('algorithm-visualizer');
    await expect(viz).toBeVisible({ timeout: 90000 });

    const pulseBar = page.getByTestId('dia-pulse-audio');
    await expect(pulseBar).toContainText('DIA Pulse', { timeout: 90000 });
    await expect(pulseBar).toContainText('Alex (Candidate)');
    await expect(pulseBar).toContainText('Maya (Mentor)');

    // Click the last transcript turn pill and verify the visualizer jumps to that turn's step
    const turnButtons = pulseBar.locator('button:has-text("→ Step")');
    const count = await turnButtons.count();
    expect(count).toBeGreaterThanOrEqual(4);

    const lastTurnBtn = turnButtons.nth(count - 1);
    const labelText = await lastTurnBtn.innerText();
    const stepMatch = labelText.match(/→ Step (\d+)/);
    expect(stepMatch).not.toBeNull();
    const targetStepNum = stepMatch![1];

    await lastTurnBtn.click();
    await expect(viz).toContainText(`Step ${targetStepNum} of`);
  });

  test('Phase D: should verify Official AC on Codeforces and render Public Recruiter Portfolio without login', async ({
    page,
    browser,
    request,
  }) => {
    test.setTimeout(90000);

    await page.goto('/login');
    if (process.env.E2E_TEST_EMAIL && process.env.E2E_TEST_PASSWORD) {
      await page.fill('input[type="email"]', process.env.E2E_TEST_EMAIL);
      await page.fill('input[type="password"]', process.env.E2E_TEST_PASSWORD);
      await page.click('button[type="submit"]');
    } else {
      await page.getByRole('button', { name: /Demo|Explore/i }).first().click();
    }
    await page.waitForURL('**/dashboard', { timeout: 15000 });

    // Ensure Codeforces @tourist is connected
    await page.goto('/platforms');
    const cfInput = page.locator('input[name="codeforces_handle"]');
    await cfInput.fill('tourist');
    const cfCard = cfInput.locator('xpath=ancestor::div[contains(@class, "rounded-xl")]');
    await cfCard.locator('button', { hasText: /Connect|Update/ }).click();
    await expect(cfCard).toContainText('@tourist', { timeout: 20000 });

    // Pick a recent Codeforces OK problem by @tourist so Official AC sync succeeds live
    const cfRes = await request.get(
      'https://codeforces.com/api/user.status?handle=tourist&from=1&count=50'
    );
    const cfJson = await cfRes.json();
    const okSub = (cfJson.result as any[]).find(
      (s) => s.verdict === 'OK' && s.problem && s.problem.contestId
    );
    expect(okSub).toBeTruthy();
    const cid = okSub.problem.contestId;
    const idx = okSub.problem.index;
    const pname = okSub.problem.name;

    await page.goto('/problems/new');
    await page.fill(
      'input[name="import_url"]',
      `https://codeforces.com/contest/${cid}/problem/${idx}`
    );
    await page.fill('input[name="title"]', `${cid}${idx} - ${pname}`);
    await page.fill('input[name="platform"]', 'codeforces');
    await page.fill(
      'textarea[name="description"]',
      `Codeforces contest ${cid} problem ${idx}: ${pname}`
    );
    await page.selectOption('select[name="difficulty"]', 'hard');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/problems\/[0-9a-f-]{36}$/, { timeout: 25000 });

    await page.click('button:has-text("Verify Official AC")');
    await expect(page.locator('text=Official Accepted (AC) Confirmed')).toBeVisible({
      timeout: 25000,
    });

    // Navigate to Public Recruiter Portfolio from Platforms page
    await page.goto('/platforms');
    const portfolioLink = page.locator('a:has-text("View Public Recruiter Portfolio")');
    await expect(portfolioLink).toBeVisible();
    const href = await portfolioLink.getAttribute('href');
    expect(href).toMatch(/^\/portfolio\/[0-9a-f-]{36}$/);

    // Open in a completely fresh unauthenticated browser context (simulating an external recruiter)
    const recruiterContext = await browser.newContext();
    const recruiterPage = await recruiterContext.newPage();
    const webBase = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3001';
    await recruiterPage.goto(`${webBase}${href}`);

    const portfolio = recruiterPage.getByTestId('recruiter-portfolio');
    await expect(portfolio).toBeVisible({ timeout: 20000 });
    await expect(portfolio).toContainText('DIA Verified Algorithmic Portfolio');
    await expect(portfolio).toContainText('@tourist');
    await expect(portfolio).toContainText(pname);
    await expect(portfolio).toContainText('✓ Official AC');

    const verifiedAcText = await recruiterPage.getByTestId('stat-verified-ac').innerText();
    expect(Number(verifiedAcText.trim())).toBeGreaterThanOrEqual(1);

    await recruiterContext.close();
  });
});
