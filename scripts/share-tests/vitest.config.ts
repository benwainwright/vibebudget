import { defineProject } from 'vitest/config';

export default defineProject({
  test: { name: 'share-tests', environment: 'node', include: ['src/**/*.test.ts'] },
});
