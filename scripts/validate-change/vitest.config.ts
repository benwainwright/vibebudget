import { defineProject } from 'vitest/config';

export default defineProject({
  test: { name: 'validate-change', environment: 'node', include: ['src/**/*.test.ts'] },
});
