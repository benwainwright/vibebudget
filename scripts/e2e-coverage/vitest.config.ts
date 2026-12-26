import { defineProject } from 'vitest/config';

export default defineProject({
  test: { name: 'e2e-coverage', environment: 'node', include: ['src/**/*.test.ts'] },
});
