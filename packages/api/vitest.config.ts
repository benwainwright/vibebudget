import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'api',
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // Each test starts its own embedded Postgres, which is slow while the whole suite runs at once.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
