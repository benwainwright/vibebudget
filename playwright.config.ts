import { defineConfig, devices } from '@playwright/test';
import { API_PORT, BANK_PORT, E2E_AUTH_SECRET, E2E_CRON_SECRET, E2E_PASSWORD, MOCK_BANK_URL } from './e2e/environment.ts';
import { API_COVERAGE_FOLDER, IS_MEASURING, START_RECORDED_API } from './scripts/e2e-coverage/src/recordings.ts';

const API_CLOSING_MS = 30_000;
const TEST_LIMIT_MS = 30_000;
const RECORDED_TEST_LIMIT_MS = 240_000;
const WAIT_MS = 5000;
const RECORDED_WAIT_MS = 20_000;
const WEB_PORT = 5174;
const BUILD_LIMIT_MS = 180_000;
const DATE_PARTS = 3;
const FIRST_DAY_WITH_PAYMENTS = 5;
const [year = '', month = '', day] = new Date().toISOString().split(/[-T]/, DATE_PARTS);
const MOCK_TODAY = [year, month, String(Math.max(Number(day), FIRST_DAY_WITH_PAYMENTS)).padStart(2, '0')].join('-');

const isCi = Boolean(process.env['CI']);
const isBuilt = isCi && !IS_MEASURING;
const START_BUILT_WEB = `npm run build:app -w @budget/web && npm run preview -w @budget/web -- --strictPort --port ${String(WEB_PORT)}`;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  timeout: IS_MEASURING ? RECORDED_TEST_LIMIT_MS : TEST_LIMIT_MS,
  expect: { timeout: IS_MEASURING ? RECORDED_WAIT_MS : WAIT_MS },
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  reporter: isCi ? [['github'], ['blob'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    serviceWorkers: 'block',
    baseURL: `http://localhost:${String(WEB_PORT)}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        channel: process.env['PLAYWRIGHT_CHANNEL'] === '' ? undefined : process.env['PLAYWRIGHT_CHANNEL'],
      },
    },
  ],
  webServer: [
    {
      command: 'npm run mock-bank -w @budget/api',
      port: BANK_PORT,
      env: { MOCK_BANK_PORT: String(BANK_PORT), MOCK_BANK_DATE: MOCK_TODAY },
    },
    {
      command: IS_MEASURING ? START_RECORDED_API : 'npm run start -w @budget/api',
      ...(IS_MEASURING && { gracefulShutdown: { signal: 'SIGTERM', timeout: API_CLOSING_MS } }),
      url: `http://localhost:${String(API_PORT)}/api/health`,
      env: {
        PORT: String(API_PORT),
        DATABASE_URL: 'memory://',
        APP_PASSWORD: E2E_PASSWORD,
        AUTH_SECRET: E2E_AUTH_SECRET,
        CRON_SECRET: E2E_CRON_SECRET,
        MONZO_API_URL: `${MOCK_BANK_URL}/monzo`,
        MONZO_AUTH_URL: `${MOCK_BANK_URL}/monzo/auth`,
        MONZO_CLIENT_ID: 'mock',
        MONZO_CLIENT_SECRET: 'mock',
        ...(IS_MEASURING && { NODE_V8_COVERAGE: API_COVERAGE_FOLDER }),
      },
    },
    {
      command: isBuilt ? START_BUILT_WEB : 'npm run dev -w @budget/web',
      port: WEB_PORT,
      timeout: BUILD_LIMIT_MS,
      env: { WEB_PORT: String(WEB_PORT), API_PORT: String(API_PORT) },
    },
  ],
});
