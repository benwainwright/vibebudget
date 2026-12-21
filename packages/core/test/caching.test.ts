import { describe, expect, it } from 'vitest';
import { isBrowserCached } from '../src/caching.ts';

describe('browser caching', () => {
  it('lets the browser keep only what the home page reads', () => {
    for (const path of [
      '/api/dashboard',
      '/api/budget/2026-12',
      '/api/reports/forecast',
      '/api/accounts',
      '/api/settings/dashboard',
      '/api/recurring/suggestions',
      '/api/pots/all',
    ]) {
      expect(isBrowserCached(path)).toBe(true);
    }
    for (const path of ['/api/transactions', '/api/budget/2026-12/categories/x', '/api/accounts/x', '/api/pots']) {
      expect(isBrowserCached(path)).toBe(false);
    }
  });
});
