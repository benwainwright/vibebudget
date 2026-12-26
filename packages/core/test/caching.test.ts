import { describe, expect, it } from 'vitest';
import { isRevalidated } from '#src/caching.ts';

describe('caching', () => {
  it('lets the browser keep only what comes from the database alone', () => {
    for (const path of [
      '/api/dashboard',
      '/api/budget/2026-12',
      '/api/budgets',
      '/api/reports/forecast',
      '/api/accounts',
      '/api/settings/dashboard',
      '/api/notifications/counts',
      '/api/recurring/suggestions',
      '/api/recurring/upcoming',
      '/api/payees',
      '/api/payees/similar',
    ]) {
      expect(isRevalidated(path)).toBe(true);
    }
    for (const path of [
      '/api/transactions',
      '/api/budget/2026-12/categories/x',
      '/api/accounts/x',
      '/api/pots',
      '/api/pots/all',
      '/api/payees/tags',
    ]) {
      expect(isRevalidated(path)).toBe(false);
    }
  });
});
