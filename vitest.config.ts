import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['packages/core', 'packages/api', 'packages/web'],
    coverage: {
      provider: 'v8',
      include: ['**/src/**'],
      exclude: [
        '**/*.test.{ts,tsx}',
        '**/src/testing/**',
        // Process entry points: they only read the environment and wire real
        // dependencies together, and are exercised by the Playwright tests.
        '**/src/server.ts',
        '**/src/dev.ts',
        '**/src/vercel.ts',
        '**/src/main.{ts,tsx}',
        '**/src/mock-bank-server.ts',
        '**/src/cli/**',
        '**/*.d.ts',
      ],
      // A shard of the tests covers only part of the code: the check is on them merged.
      thresholds: process.env.VITEST_SHARD ? undefined : { lines: 100, functions: 100, branches: 100, statements: 100 },
      reporter: ['text', 'html', 'json-summary'],
    },
  },
});
