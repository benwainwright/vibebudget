import { defineConfig } from 'vitest/config';

const isWholeRun = (process.env['VITEST_SHARD'] ?? '') === '';

export default defineConfig({
  test: {
    projects: [
      'packages/core',
      'packages/api',
      'packages/web',
      'scripts/validate-change',
      'scripts/e2e-coverage',
      'scripts/e2e-results',
    ],
    coverage: {
      provider: 'v8',
      include: ['**/src/**'],
      exclude: [
        '**/*.test.{ts,tsx}',
        '**/src/server.ts',
        '**/src/vercel.ts',
        '**/src/main.{ts,tsx}',
        '**/src/mock-bank-server.ts',
        '**/src/cli/**',
        '**/*.d.ts',
      ],
      ...(isWholeRun && {
        thresholds: { lines: 100, functions: 100, branches: 100, statements: 100 },
      }),
      reporter: ['text', 'html', 'json-summary'],
    },
  },
});
