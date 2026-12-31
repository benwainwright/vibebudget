import { waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'bun:test';
import { useSavePotSettings } from '#src/queries/useSavePotSettings.ts';
import { useHistory } from '#src/queries/useHistory.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import { useSyncAccount, useSyncingAccounts } from '#src/queries/useSyncAccount.ts';
import * as useQueries from '#src/queries/use-queries.ts';
import { runHook } from '#test/support/run-hook.tsx';

const RANGE = ['2026-12-01', '2026-12-31'] as const;

describe('hooks that read from the API', () => {
  it.each([
    { name: 'accounts', useIt: () => useQueries.useAccounts(), path: '/api/accounts' },
    { name: 'categories', useIt: () => useQueries.useCategories(), path: '/api/categories' },
    { name: 'budget', useIt: () => useQueries.useBudget('2026-12'), path: '/api/budget/2026-12' },
    {
      name: 'category activity',
      useIt: () => useQueries.useCategoryActivity('2026-12', 'rent'),
      path: '/api/budget/2026-12/categories/rent/activity',
    },
    { name: 'me', useIt: () => useQueries.useMe(), path: '/api/me' },
    { name: 'bank status', useIt: () => useQueries.useBankStatus(), path: '/api/bank/status' },
    { name: 'rules', useIt: () => useQueries.useRules(), path: '/api/rules' },
    { name: 'recurring', useIt: () => useQueries.useRecurring(), path: '/api/recurring' },
    { name: 'upcoming', useIt: () => useQueries.useUpcoming({ from: RANGE[0], to: RANGE[1] }), path: '/api/recurring/upcoming' },
    { name: 'schedule suggestions', useIt: () => useQueries.useScheduleSuggestions('recent'), path: '/api/recurring/suggestions' },
    { name: 'tags', useIt: () => useQueries.useTags(), path: '/api/tags' },
    { name: 'payees', useIt: () => useQueries.usePayees(), path: '/api/payees' },
    { name: 'similar payees', useIt: () => useQueries.useSimilarPayees(true), path: '/api/payees/similar' },
    { name: 'dashboard', useIt: () => useQueries.useDashboard(), path: '/api/dashboard' },
    {
      name: 'overdue options',
      useIt: () => useQueries.useOverdueOptions('s1', RANGE[0]),
      path: `/api/recurring/s1/payments/${RANGE[0]}/options`,
    },
    { name: 'spending', useIt: () => useQueries.useSpending(...RANGE), path: '/api/reports/spending' },
    { name: 'payee spending', useIt: () => useQueries.usePayeeSpending(...RANGE), path: '/api/reports/payees' },
    { name: 'balances', useIt: () => useQueries.useBalances(...RANGE), path: '/api/reports/balances' },
    { name: 'awaiting', useIt: () => useQueries.useAwaiting(), path: '/api/transactions/awaiting' },
    { name: 'dashboard layout', useIt: () => useQueries.useDashboardLayout(), path: '/api/settings/dashboard' },
    {
      name: 'category explanation',
      useIt: () => useQueries.useCategoryExplanation('t1'),
      path: '/api/transactions/t1/category-explanation',
    },
    { name: 'pair options', useIt: () => useQueries.usePairOptions('t1'), path: '/api/transactions/t1/pair-options' },
    { name: 'forecast', useIt: () => useQueries.useForecast({ months: '12' }), path: '/api/reports/forecast' },
    { name: 'scenarios', useIt: () => useQueries.useScenarios(), path: '/api/scenarios' },
    { name: 'scenario base', useIt: () => useQueries.useScenarioBase(), path: '/api/scenarios/base' },
  ])('reads $name', async ({ useIt, path }) => {
    const reply = [{ id: 'one' }];
    const hook = runHook<{ data: unknown }>(useIt, { routes: { [`GET ${path}`]: reply } });
    await waitFor(() => {
      expect(hook.current().data).toEqual(reply);
    });
  });

  it('asks for a report’s activity by category, naming the lack of one', async () => {
    const hook = runHook(
      () => useQueries.useReportActivity({ kind: 'spending', from: RANGE[0], to: RANGE[1], categoryIds: ['rent', null] }),
      {
        routes: { 'GET /api/reports/spending/activity': [] },
      },
    );
    await waitFor(() => {
      expect(hook.current().data).toEqual([]);
    });
    expect(hook.api.requests[0]?.query.get('categories')).toBe('rent,none');
  });

  it('reads pots and the list of them', async () => {
    const hook = runHook(() => [useQueries.usePots().data, useQueries.usePotList().data], {
      routes: {
        'GET /api/pots': { pots: [], settings: {}, plan: null, error: null },
        'GET /api/pots/all': { accounts: [], hiddenPotIds: [] },
      },
    });
    await waitFor(() => {
      expect(hook.current()).toMatchObject([{ pots: [] }, { accounts: [] }]);
    });
  });

  it('waits until it’s wanted', () => {
    const hook = runHook(() => {
      useQueries.usePairOptions(null);
      useQueries.useSimilarPayees(false);
      useQueries.useScheduleSuggestions('all', false);
      useQueries.useTransactions({}, false);
    });
    expect(hook.api.requests).toEqual([]);
  });

  it('reads transactions a page at a time', async () => {
    const hook = runHook(() => useQueries.useTransactions({ accountId: 'a1' }), {
      routes: { 'GET /api/transactions': { items: [], nextCursor: 'more' } },
    });
    await waitFor(() => {
      expect(hook.current().hasNextPage).toBe(true);
    });
    await hook.act(({ fetchNextPage }) => fetchNextPage());
    expect(hook.api.requests.map(({ query }) => query.get('cursor'))).toEqual([null, 'more']);
  });
});

describe('useSavePotSettings', () => {
  it('sends the change', async () => {
    const hook = runHook(() => ({ status: useQueries.usePots(), save: useSavePotSettings() }), {
      routes: { 'GET /api/pots': { pots: [], settings: {}, plan: null, error: null }, 'PATCH /api/pots/settings': {} },
    });
    await waitFor(() => {
      expect(hook.current().status.data).toBeDefined();
    });
    await hook.act(({ save }) => save.mutateAsync({ keepInAccount: 500 }));
    expect(hook.api.bodies('PATCH', '/api/pots/settings')).toEqual([{ keepInAccount: 500 }]);
  });
});

const entry = (status: string) => ({ entries: [{ kind: 'auto', run: { status } }], next: null });

describe('useHistory', () => {
  it('asks again while auto budget is running', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const replies = [entry('running'), entry('done')];
    const hook = runHook(() => useHistory('all'), { routes: { 'GET /api/history': () => replies.shift() } });
    await vi.waitFor(() => {
      expect(hook.current().data).toBeDefined();
    });
    await vi.advanceTimersByTimeAsync(3000);
    await vi.waitFor(() => {
      expect(hook.current().data?.pages).toEqual<unknown>([entry('done')]);
    });
    await vi.advanceTimersByTimeAsync(9000);
    expect(hook.api.requests).toHaveLength(2);
    vi.useRealTimers();
  });
});

describe('useOptimistic', () => {
  it('shows a write at once, takes it back if it fails, then fetches what it affects', async () => {
    const saving = Promise.withResolvers();
    const hook = runHook(() =>
      useOptimistic({
        mutationFn: () => saving.promise,
        affects: [['rules']],
        scope: 'rules',
        update: (queryClient, name: string) => queryClient.setQueryData(['rules'], [name]),
      }),
    );
    hook.queryClient.setQueryData(['rules'], ['Old']);
    const refetched = vi.spyOn(hook.queryClient, 'invalidateQueries');
    await hook.act(({ mutate }) => {
      mutate('New');
    });
    expect(hook.queryClient.getQueryData(['rules'])).toEqual(['New']);
    expect(refetched).not.toHaveBeenCalled();
    await hook.act(() => {
      saving.reject(new Error('Not today'));
    });
    expect(hook.queryClient.getQueryData(['rules'])).toEqual(['Old']);
    expect(refetched).toHaveBeenCalledExactlyOnceWith({ queryKey: ['rules'] });
    expect(document.body).toHaveTextContent('Not today');
  });

  it('takes nothing back once whoever made it has signed out, even when someone else has since signed in', async () => {
    const saving = Promise.withResolvers();
    const hook = runHook(() =>
      useOptimistic({
        mutationFn: () => saving.promise,
        affects: [['rules']],
        update: (queryClient, name: string) => queryClient.setQueryData(['rules', 'new'], [name]),
      }),
    );
    hook.queryClient.setQueryData(['rules', 'gone'], ['Ben’s']);
    hook.queryClient.setQueryData(['rules', 'reread'], ['Ben’s']);
    await hook.act(({ mutate }) => {
      mutate('New');
    });
    hook.queryClient.clear();
    hook.queryClient.setQueryData(['rules', 'reread'], ['Sam’s']);
    await hook.act(() => {
      saving.reject(new Error('Not today'));
    });
    expect(hook.queryClient.getQueriesData({ queryKey: ['rules'] })).toEqual([[['rules', 'reread'], ['Sam’s']]]);
  });

  it('has the pots looked at afresh next time they’re shown, once the budget changes', async () => {
    const hook = runHook(() =>
      useOptimistic({ mutationFn: () => Promise.resolve(), affects: [['budget']], update: (_queryClient, _input: string) => undefined }),
    );
    hook.queryClient.setQueryData(['pots'], 'last plan');
    hook.queryClient.setQueryData(['pots', 'all'], 'every pot');
    await hook.act(({ mutateAsync }) => mutateAsync('New'));
    expect(hook.queryClient.getQueryState(['pots'])).toHaveProperty('isInvalidated', true);
    expect(hook.queryClient.getQueryState(['pots', 'all'])).toHaveProperty('isInvalidated', false);
  });
});

describe('useSyncAccount', () => {
  it.each([
    [1, 'Imported 1 new transaction'],
    [2, 'Imported 2 new transactions'],
  ])('says it imported %i', async (imported, message) => {
    const hook = runHook(useSyncAccount, { routes: { 'POST /api/accounts/a1/sync': { imported } } });
    await hook.act(({ mutateAsync }) => mutateAsync('a1'));
    expect(document.body).toHaveTextContent(message);
  });
});

describe('useSyncingAccounts', () => {
  it('lists the accounts being synced, until they’re done', async () => {
    const syncing = Promise.withResolvers();
    const hook = runHook(() => ({ sync: useSyncAccount(), ids: useSyncingAccounts() }), {
      routes: { 'POST /api/accounts/a1/sync': () => syncing.promise },
    });
    await hook.act(({ sync }) => {
      sync.mutate('a1');
    });
    await waitFor(() => {
      expect(hook.current().ids).toEqual(['a1']);
    });
    await hook.act(() => {
      syncing.resolve({ imported: 0 });
    });
    await waitFor(() => {
      expect(hook.current().ids).toEqual([]);
    });
  });
});
