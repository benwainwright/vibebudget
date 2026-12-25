import { defineConfig, devices } from '@playwright/test';

const WEB_PORT = 5174;
const API_PORT = 3101;
const BANK_PORT = 4011;
const now = new Date();
/** What the mock Monzo takes as today: today, or early in a month the 5th, so its transactions (up to four days old) are all in it. */
const MOCK_TODAY = `${now.toISOString().slice(0, 7)}-${String(Math.max(now.getUTCDate(), 5)).padStart(2, '0')}`;

export const E2E_PASSWORD = 'e2e-password';
/** Signs sessions, and makes the secret in the address Monzo's webhooks are sent to. */
export const E2E_AUTH_SECRET = 'e2e-secret';
export const MOCK_BANK_URL = `http://localhost:${String(BANK_PORT)}`;
export const API_URL = `http://localhost:${String(API_PORT)}/api`;

/**
 * Runs the real web app and API against an in-memory database and the fake
 * Monzo API, so the tests need no bank credentials and leave nothing behind.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${String(WEB_PORT)}`,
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
      env: { MOCK_BANK_PORT: String(BANK_PORT), MOCK_BANK_DATE: MOCK_TODAY },
    },
    {
      command: 'npm run start -w @budget/api',
      url: `http://localhost:${String(API_PORT)}/api/health`,
      env: {
        PORT: String(API_PORT),
        DATABASE_URL: 'memory://',
        APP_PASSWORD: E2E_PASSWORD,
        AUTH_SECRET: E2E_AUTH_SECRET,
        MONZO_API_URL: `${MOCK_BANK_URL}/monzo`,
        MONZO_AUTH_URL: `${MOCK_BANK_URL}/monzo/auth`,
        MONZO_CLIENT_ID: 'mock',
        MONZO_CLIENT_SECRET: 'mock',
      },
    },
    {
      command: 'npm run dev -w @budget/web',
      port: WEB_PORT,
      env: { WEB_PORT: String(WEB_PORT), API_PORT: String(API_PORT) },
    },
  ],
});
