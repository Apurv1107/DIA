import { test, expect } from '@playwright/test';

const API_BASE = process.env.PLAYWRIGHT_API_URL || 'http://localhost:8001';

test.describe('Live OAuth Connectors (Google, GitHub, Codeforces)', () => {
  test('should open valid Google OAuth consent popup from Login page without redirect_uri errors', async ({
    page,
    request,
  }) => {
    const provRes = await request.get(`${API_BASE}/api/v1/oauth/providers`);
    expect(provRes.ok()).toBeTruthy();
    const providers = (await provRes.json()) as Array<{ provider: string; configured: boolean }>;
    const googleCfg = providers.find((p) => p.provider === 'google');
    test.skip(!googleCfg?.configured, 'Google OAuth not configured on target API');

    await page.goto('/login');
    const popupPromise = page.waitForEvent('popup', { timeout: 20000 });
    await page.click('button:has-text("Continue with Google")');
    const popup = await popupPromise;
    await popup.waitForLoadState('domcontentloaded', { timeout: 20000 });

    const popupUrl = popup.url();
    expect(popupUrl).toContain('accounts.google.com');
    const bodyText = await popup.locator('body').innerText();
    expect(bodyText).not.toContain('redirect_uri_mismatch');
    expect(bodyText).not.toContain('invalid_client');
    await popup.close();
  });

  test('should open valid GitHub OAuth login popup from Login page without 404 or redirect errors', async ({
    page,
    request,
  }) => {
    const provRes = await request.get(`${API_BASE}/api/v1/oauth/providers`);
    expect(provRes.ok()).toBeTruthy();
    const providers = (await provRes.json()) as Array<{ provider: string; configured: boolean }>;
    const githubCfg = providers.find((p) => p.provider === 'github');
    test.skip(!githubCfg?.configured, 'GitHub OAuth not configured on target API');

    await page.goto('/login');
    const popupPromise = page.waitForEvent('popup', { timeout: 20000 });
    await page.click('button:has-text("Continue with GitHub")');
    const popup = await popupPromise;
    await popup.waitForLoadState('domcontentloaded', { timeout: 20000 });

    const popupUrl = popup.url();
    expect(popupUrl).toContain('github.com/login');
    const bodyText = await popup.locator('body').innerText();
    expect(bodyText).not.toContain('redirect_uri is not associated');
    await popup.close();
  });

  test('should generate valid Codeforces OpenID Connect authorization URL', async ({ request }) => {
    const provRes = await request.get(`${API_BASE}/api/v1/oauth/providers`);
    expect(provRes.ok()).toBeTruthy();
    const providers = (await provRes.json()) as Array<{ provider: string; configured: boolean }>;
    const cfCfg = providers.find((p) => p.provider === 'codeforces');
    test.skip(!cfCfg?.configured, 'Codeforces OAuth not configured on target API');

    const urlRes = await request.get(`${API_BASE}/api/v1/oauth/codeforces/url?mode=login`);
    expect(urlRes.ok()).toBeTruthy();
    const { auth_url } = await urlRes.json();
    expect(auth_url).toContain('https://codeforces.com/oauth/authorize');
    expect(auth_url).toContain('scope=openid');
    expect(auth_url).toContain('%2Fapi%2Fv1%2Foauth%2Fcodeforces%2Fcallback');
  });
});
