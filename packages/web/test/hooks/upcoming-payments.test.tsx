import { waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useUpcomingPayments } from '#src/components/domain/payments/UpcomingPayments/useUpcomingPayments.ts';
import { account } from '#test/support/harness.tsx';
import { runHook } from '#test/support/run-hook.tsx';

afterEach(() => {
  vi.unstubAllGlobals();
});

const payment = (
  categoryId: string | null,
  splits: { categoryId: string; amount: number }[] = [],
) => ({
  splits,
  usual: { amount: -100, categoryId, isSalary: false },
});

describe('useUpcomingPayments', () => {
  it('names the category each payment goes to, once they’re known', async () => {
    const hook = runHook(useUpcomingPayments, {
      routes: {
        'GET /api/accounts': [account({ id: 'acc-2', name: 'Savings' })],
        'GET /api/categories': {
          groups: [],
          categories: [{ id: 'food', groupId: 'g1', name: 'Food', sortOrder: 0 }],
        },
      },
    });
    const { categoryOf } = hook.current();
    expect(categoryOf(payment('food'))).toBeNull();
    await waitFor(() => {
      expect(hook.current().categoryOf(payment('food'))).toEqual({ name: 'Food' });
      expect(hook.current().categoryOf(payment('transfer:acc-2'))?.name).toBe('Transfer: Savings');
    });
    expect(hook.current().categoryOf(payment(null))).toBeNull();
    const parts = [
      { categoryId: 'food', amount: -60 },
      { categoryId: 'income', amount: -40 },
    ];
    expect(hook.current().categoryOf(payment('food', parts))).toEqual({
      name: 'Split',
      parts: 'Food, Ready to Assign',
    });
  });
});
