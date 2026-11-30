import { test, expect } from '@playwright/test';
import { APIRequestContext } from '@playwright/test';

test.describe('Backend API Integration', () => {
  let request: APIRequestContext;

  test.beforeAll(async ({ playwright }) => {
    request = await playwright.request.newContext({
      baseURL: process.env.PLAYWRIGHT_API_URL || 'http://localhost:8001',
    });
  });

  test('health endpoint should respond', async () => {
    const response = await request.get('/health');
    expect(response.ok()).toBeTruthy();
    const body = await response.json();
    expect(body.status).toBe('ok');
  });

  test('API routes should be documented', async () => {
    const response = await request.get('/openapi.json');
    expect(response.ok()).toBeTruthy();
    const body = await response.json();
    expect(body.paths).toBeDefined();
    expect(body.paths['/api/v1/problems']).toBeDefined();
    expect(body.paths['/api/v1/me']).toBeDefined();
  });

  test('API should require authentication for protected endpoints', async () => {
    const response = await request.get('/api/v1/problems');
    expect([401, 403]).toContain(response.status());
  });
});
