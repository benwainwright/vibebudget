import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['packages/core', 'packages/api', 'packages/web', 'packages/infra'],
    coverage: {
      provider: 'v8',
      include: ['**/src/**'],
      exclude: [
        // Process entry points: they only read the environment and wire real
        // dependencies together, and are exercised by the Playwright tests.
        '**/src/server.ts',
        '**/src/vercel.ts',
        '**/src/main.{ts,tsx}',
        '**/src/gocardless/mock-server.ts',
        '**/src/cli/**',
        '**/*.d.ts',
      ],
      thresholds: { lines: 100, functions: 100, branches: 100, statements: 100 },
      reporter: ['text', 'html', 'json-summary'],
    },
  },
});
