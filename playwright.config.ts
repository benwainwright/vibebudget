import { generateKeyPairSync } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

const WEB_PORT = 5174;
const API_PORT = 3101;
const BANK_PORT = 4011;
const month = new Date().toISOString().slice(0, 7);
// A throwaway key for the fake Enable Banking application.
const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});

export const E2E_PASSWORD = 'e2e-password';
/** Signs sessions, and makes the secret in the address Monzo's webhooks are sent to. */
export const E2E_AUTH_SECRET = 'e2e-secret';
export const MOCK_BANK_URL = `http://localhost:${BANK_PORT}`;
export const API_URL = `http://localhost:${API_PORT}/api`;

/**
 * Runs the real web app and API against an in-memory database and the fake
 * Enable Banking and GoCardless APIs, so the tests need no bank credentials
 * and leave nothing behind.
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
        AUTH_SECRET: E2E_AUTH_SECRET,
        MONZO_API_URL: `${MOCK_BANK_URL}/monzo`,
        MONZO_AUTH_URL: `${MOCK_BANK_URL}/monzo/auth`,
        MONZO_CLIENT_ID: 'mock',
        MONZO_CLIENT_SECRET: 'mock',
        ENABLE_BANKING_BASE_URL: `${MOCK_BANK_URL}/enablebanking`,
        ENABLE_BANKING_APPLICATION_ID: 'e2e-app',
        ENABLE_BANKING_PRIVATE_KEY: privateKey,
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
