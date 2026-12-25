import { defineConfig, devices } from '@playwright/test';

const WEB_PORT = 5174;
const API_PORT = 3101;
const BANK_PORT = 4011;
const DATE_PARTS = 3;
const FIRST_DAY_WITH_PAYMENTS = 5;
const [year = '', month = '', day] = new Date().toISOString().split(/[-T]/, DATE_PARTS);
const MOCK_TODAY = [year, month, String(Math.max(Number(day), FIRST_DAY_WITH_PAYMENTS)).padStart(2, '0')].join('-');

export const E2E_PASSWORD = 'e2e-password';
export const E2E_AUTH_SECRET = 'e2e-secret';
export const MOCK_BANK_URL = `http://localhost:${String(BANK_PORT)}`;
export const API_URL = `http://localhost:${String(API_PORT)}/api`;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${String(WEB_PORT)}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], channel: process.env['PLAYWRIGHT_CHANNEL'] || undefined },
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
