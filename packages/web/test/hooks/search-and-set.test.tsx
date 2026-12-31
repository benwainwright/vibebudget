import { MAX_BULK_TRANSACTIONS } from '@budget/core';
import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { useProposal } from '#src/pages/TransactionsPage/SearchAndSet/useProposal.ts';
import { useSearchAndSet } from '#src/pages/TransactionsPage/SearchAndSet/useSearchAndSet.ts';
import { useShownAccount } from '#src/pages/TransactionsPage/useShownAccount.ts';
import { account, transaction, type ApiRequest } from '#test/support/harness.tsx';
import { runHook } from '#test/support/run-hook.tsx';

const PAGE = 500;
const WANTED = { changes: { payee: 'Shop' }, set: { payee: 'Shop' }, where: 'amount < 0' };

const endless = ({ query }: ApiRequest) => {
  const start = Number(query.get('cursor') ?? 0);
  return {
    items: Array.from({ length: PAGE }, (_item, index) => transaction({ id: String(start + index) })),
    nextCursor: String(start + PAGE),
  };
};

const proposing = (transactions: unknown) =>
  runHook(() => useProposal(useShownAccount(undefined)), {
    path: '/transactions?accountId=acc-1',
    routes: { 'GET /api/accounts': [account()], 'GET /api/transactions': transactions },
  });

describe('useProposal', () => {
  it('reads every page of what matches', async () => {
    const hook = proposing(({ query }: ApiRequest) =>
      query.has('cursor')
        ? { items: [transaction({ id: 'last' })], nextCursor: null }
        : { items: [transaction({ id: 'first' })], nextCursor: 'more' },
    );
    await hook.act(({ find }) => {
      find(WANTED);
    });
    await waitFor(() => {
      expect(hook.current().isAsking).toBe(true);
    });
    expect(hook.current().proposal?.matches.map(({ id }) => id)).toEqual(['first', 'last']);
    await hook.act(({ dismiss }) => {
      dismiss();
    });
    expect(hook.current().isAsking).toBe(false);
  });

  it('refuses more than can change at once, without reading them all', async () => {
    const hook = proposing(endless);
    await hook.act(({ find }) => {
      find(WANTED);
    });
    await waitFor(() => {
      expect(hook.current().problem).toContain('the most that can change at once');
    });
    expect(hook.current().isAsking).toBe(false);
    expect(hook.api.sent('GET', '/api/transactions')).toHaveLength(MAX_BULK_TRANSACTIONS / PAGE + 1);
  });

  it('doesn’t ask when the matches can’t be read', async () => {
    const hook = proposing(() => ({ status: 500, body: { error: 'Database gone' } }));
    await hook.act(({ find }) => {
      find(WANTED);
    });
    await waitFor(() => {
      expect(document.body).toHaveTextContent('Database gone');
    });
    expect(hook.current()).toMatchObject({ isAsking: false, isFinding: false });
  });
});

describe('useSearchAndSet', () => {
  it('waits for the accounts and categories, so that it can’t change more than was meant', async () => {
    const hook = runHook(() => useSearchAndSet(useShownAccount(undefined)), { path: '/transactions' });
    await hook.act(({ review }) => {
      review('set payee = Shop where amount < 0');
    });
    expect(hook.current().problem).toContain('haven’t loaded yet');
    expect(hook.api.sent('GET', '/api/transactions')).toEqual([]);
    await hook.act(({ startAgain }) => {
      startAgain();
    });
    expect(hook.current().problem).toBeUndefined();
  });
});
