import type { Account } from '@budget/core';
import { describe, expect, it } from 'bun:test';
import { useCashAccounts } from '#src/budget/useCashAccounts.ts';
import { account } from '#test/support/harness.tsx';
import { runHook } from '#test/support/run-hook.tsx';

const cash = (id: string, fields: Partial<Account> = {}) => account({ id, type: 'cash', ...fields });

describe('useCashAccounts', () => {
  it('finds open cash accounts that are in the budget', async () => {
    const hook = runHook(() => useCashAccounts());
    expect(hook.current()).toEqual([]);
    await hook.act(() => {
      hook.queryClient.setQueryData(
        ['accounts'],
        [account(), cash('wallet'), cash('old', { closed: true }), cash('coins', { onBudget: false })],
      );
    });
    expect(hook.current().map(({ id }) => id)).toEqual(['wallet']);
  });
});
