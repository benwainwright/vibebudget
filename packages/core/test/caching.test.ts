import { describe, expect, it } from 'vitest';
import { isRevalidated } from '../src/caching.ts';

describe('caching', () => {
  it('lets the browser keep only what the home page reads from the database', () => {
    for (const path of [
      '/api/dashboard',
      '/api/budget/2026-12',
      '/api/reports/forecast',
      '/api/accounts',
      '/api/settings/dashboard',
      '/api/recurring/suggestions',
      '/api/recurring/upcoming',
    ]) {
      expect(isRevalidated(path)).toBe(true);
    }
    for (const path of ['/api/transactions', '/api/budget/2026-12/categories/x', '/api/accounts/x', '/api/pots', '/api/pots/all']) {
      expect(isRevalidated(path)).toBe(false);
    }
  });
});
