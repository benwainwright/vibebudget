import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['packages/core', 'packages/api', 'packages/web', 'scripts/validate-change'],
    coverage: {
      provider: 'v8',
      include: ['**/src/**'],
      exclude: [
        '**/*.test.{ts,tsx}',
        '**/src/test/**',
        '**/src/server.ts',
        '**/src/dev.ts',
        '**/src/vercel.ts',
        '**/src/main.{ts,tsx}',
        '**/src/mock-bank-server.ts',
        '**/src/cli/**',
        '**/*.d.ts',
      ],
      ...(process.env['VITEST_SHARD'] ? {} : { thresholds: { lines: 100, functions: 100, branches: 100, statements: 100 } }),
      reporter: ['text', 'html', 'json-summary'],
    },
  },
});
