import type { BudgetMonth } from '@budget/core';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'bun:test';
import { TRANSACTION_LISTS } from '#src/cache/transaction-lists.ts';
import { showEntry } from '#src/pages/AddTransactionPage/HandEntryForm/show-entry.ts';
import { lineIn } from '#test/support/budget-lines.ts';
import { budget, month } from '#test/support/budget-page.tsx';
import { account, transaction } from '#test/support/harness.tsx';

const entry = transaction({ id: 'typed', date: '2026-12-10', categoryId: 'phone', amount: -700 });
const older = transaction({ id: 'older', date: '2026-12-01' });
const newer = transaction({ id: 'newer', date: '2026-12-20' });

const list = (...pages: unknown[][]) => ({ pages: pages.map((items) => ({ items, nextCursor: null })), pageParams: [null] });

const key = (filters: object) => [...TRANSACTION_LISTS, filters];

describe('showing a payment typed in before the server has it', () => {
  it('puts it in its place in the lists it belongs in', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(key({}), list([newer, older], [older]));
    queryClient.setQueryData(key({ accountId: 'another' }), list([older]));
    queryClient.setQueryData(key({ query: 'payee = Cafe' }), list([older]));
    queryClient.setQueryData(['accounts'], [account({ balance: 1000 })]);
    showEntry(queryClient, entry);
    expect(queryClient.getQueryData(key({}))).toEqual(list([newer, entry, older], [older]));
    expect(queryClient.getQueryData(key({ accountId: 'another' }))).toEqual(list([older]));
    expect(queryClient.getQueryData(key({ query: 'payee = Cafe' }))).toEqual(list([older]));
    expect(queryClient.getQueryData(['accounts'])).toMatchObject([{ balance: 300 }]);
  });

  it('adds it to the home page’s recent payments and its category’s spending', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(['dashboard'], { recent: [newer, older] });
    queryClient.setQueryData(['budget', month], budget());
    showEntry(queryClient, entry);
    expect(queryClient.getQueryData(['dashboard'])).toEqual({ recent: [newer, entry, older] });
    const { groups } = queryClient.getQueryData<ReturnType<typeof budget>>(['budget', month])!;
    expect(groups[0]?.categories.find(({ id }) => id === 'phone')).toMatchObject({ activity: -700, available: -700 });
  });

  it('counts each part of a split, but not one without a category', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(['budget', month], budget());
    const splits = [
      { categoryId: 'phone', amount: -200, memo: '' },
      { categoryId: null, amount: -500, memo: '' },
    ];
    showEntry(queryClient, { ...entry, categoryId: null, splits } as never);
    const { groups } = queryClient.getQueryData<ReturnType<typeof budget>>(['budget', month])!;
    expect(groups[0]?.categories.find(({ id }) => id === 'phone')).toMatchObject({ activity: -200 });
  });

  it('leaves the budget alone for an account off it', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(['budget', month], budget());
    queryClient.setQueryData(['accounts'], [account({ onBudget: false, balance: 1000 })]);
    showEntry(queryClient, entry);
    expect(queryClient.getQueryData(['budget', month])).toEqual(budget());
    expect(queryClient.getQueryData(['accounts'])).toMatchObject([{ balance: 300 }]);
  });

  it('takes a payment in cash from what’s set aside, not from its category', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(['budget', month], budget());
    queryClient.setQueryData(['accounts'], [account({ type: 'cash' })]);
    showEntry(queryClient, entry);
    showEntry(queryClient, { ...entry, id: 'pay', categoryId: 'income', amount: 2000 });
    const shown = queryClient.getQueryData<BudgetMonth>(['budget', month])!;
    expect(shown).toMatchObject({ readyToAssign: budget().readyToAssign, cashSetAside: 1300 });
    expect(lineIn(shown, 'phone')).toMatchObject({ activity: 0, cashActivity: -700, available: 0 });
  });
});
