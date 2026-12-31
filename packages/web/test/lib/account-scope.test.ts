import { describe, expect, it } from 'bun:test';
import type { Account } from '@budget/core';
import { buildAccountScope } from '#src/lib/account-scope.ts';
import { account } from '#test/support/harness.tsx';

const accounts = [
  account({ id: 'old', name: 'Savings', closed: true }),
  account({ id: 'new', name: 'Savings' }),
  account({ id: 'shut', name: 'Gone', closed: true }),
  account({ id: 'one', name: 'Twin' }),
  account({ id: 'two', name: 'Twin' }),
] as Account[];

describe('accountScope', () => {
  it.each([
    { text: 'account = savings', id: 'new', isWhole: true },
    { text: 'account = Gone', id: 'shut', isWhole: true },
    { text: 'account = Twin', id: undefined, isWhole: false },
    { text: 'account = Nowhere', id: undefined, isWhole: false },
    { text: 'account = Savings and account = Gone', id: undefined, isWhole: false },
    { text: 'account = Savings and payee = Cafe', id: 'new', isWhole: false },
    { text: 'account = all', id: undefined, isWhole: true },
  ])('settles “$text” on one account or none', ({ text, id, isWhole }) => {
    const scope = buildAccountScope(text, accounts);
    expect([scope.isNamed, scope.account?.id, scope.isWhole]).toEqual([true, id, isWhole]);
  });

  it('knows whether it has to wait for the accounts', () => {
    expect(buildAccountScope('account = Savings', undefined)).toMatchObject({ isKnown: false, isWhole: false });
    expect(buildAccountScope('account = all', undefined)).toMatchObject({ isKnown: true, isWhole: true });
    expect(buildAccountScope('payee = Cafe', undefined)).toMatchObject({ isNamed: false, isKnown: true, clause: '' });
  });
});
