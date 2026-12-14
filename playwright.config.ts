import { defineConfig, devices } from '@playwright/test';

const WEB_PORT = 5174;
const API_PORT = 3101;
const BANK_PORT = 4011;
const month = new Date().toISOString().slice(0, 7);

export const E2E_PASSWORD = 'e2e-password';
export const MOCK_BANK_URL = `http://localhost:${BANK_PORT}`;

/**
 * Runs the real web app and API against an in-memory database and the fake
 * GoCardless API, so the tests need no bank credentials and leave nothing behind.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      // Set PLAYWRIGHT_CHANNEL=chrome to use an installed Google Chrome instead of Playwright's Chromium.
      use: { ...devices['Desktop Chrome'], channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
    },
  ],
  webServer: [
    {
      command: 'npm run mock-bank -w @budget/api',
      port: BANK_PORT,
      env: { MOCK_BANK_PORT: String(BANK_PORT), MOCK_BANK_DATE: `${month}-15` },
    },
    {
      command: 'npm run start -w @budget/api',
      url: `http://localhost:${API_PORT}/api/health`,
      env: {
        PORT: String(API_PORT),
        DATABASE_URL: 'memory://',
        APP_PASSWORD: E2E_PASSWORD,
        AUTH_SECRET: 'e2e-secret',
        GOCARDLESS_BASE_URL: MOCK_BANK_URL,
        GOCARDLESS_SECRET_ID: 'mock',
        GOCARDLESS_SECRET_KEY: 'mock',
      },
    },
    {
      command: 'npm run dev -w @budget/web',
      port: WEB_PORT,
      env: { WEB_PORT: String(WEB_PORT), API_PORT: String(API_PORT) },
    },
  ],
});
