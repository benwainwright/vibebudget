import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { queries } from '#src/queries/queries.ts';
import { refreshOnceQuiet } from '#src/queries/refresh-once-quiet.ts';
import { prefetchPage } from '#src/queries/route-data.ts';
import { normalise, type TransactionFilters } from '#src/queries/transaction-filters.ts';
import { account, mockApi } from '#test/support/harness.tsx';

const POTS = 'GET /api/pots';

const pots = (accountId: string, names: string[]) => ({
  settings: { accountId, enabled: true },
  pots: names.map((name) => ({ name })),
  plan: names.length > 0 ? { transfers: names } : null,
  error: null as string | null,
});

const readPots = (queryClient: QueryClient) =>
  queryClient.query({ ...queries.pots(), staleTime: 0 });

const list = (main: string[], joint: string[]) => ({
  accounts: [
    { accountId: 'main', pots: main },
    { accountId: 'joint', pots: joint },
  ],
});

describe('pots Monzo leaves out', () => {
  it('stay as they were for the same account', async () => {
    const queryClient = new QueryClient();
    mockApi({ [POTS]: pots('main', ['Bills']) });
    await readPots(queryClient);
    mockApi({ [POTS]: pots('main', []) });
    expect(await readPots(queryClient)).toMatchObject({
      pots: [{ name: 'Bills' }],
      plan: { transfers: ['Bills'] },
    });
    mockApi({ [POTS]: { ...pots('main', []), error: 'offline' } });
    expect(await readPots(queryClient)).toMatchObject({
      pots: [{ name: 'Bills' }],
      plan: null,
      error: 'offline',
    });
  });

  it('come without their last moves while something is overspent', async () => {
    const queryClient = new QueryClient();
    mockApi({ [POTS]: pots('main', ['Bills']) });
    await readPots(queryClient);
    mockApi({ [POTS]: { ...pots('main', []), plan: { transfers: [], overspent: ['Food'] } } });
    expect(await readPots(queryClient)).toMatchObject({
      pots: [{ name: 'Bills' }],
      plan: { transfers: [], overspent: ['Food'] },
    });
  });

  it('are gone for another account, or replaced by the ones it has now', async () => {
    const queryClient = new QueryClient();
    mockApi({ [POTS]: pots('main', ['Bills']) });
    await readPots(queryClient);
    mockApi({ [POTS]: pots('main', ['Fun']) });
    expect(await readPots(queryClient)).toMatchObject({ pots: [{ name: 'Fun' }] });
    mockApi({ [POTS]: pots('joint', []) });
    expect(await readPots(queryClient)).toMatchObject({ pots: [] });
  });

  it('are remembered after closing the app, but not a list with none', async () => {
    mockApi({ [POTS]: pots('main', ['Bills']) });
    await readPots(new QueryClient());
    mockApi({ [POTS]: pots('joint', []) });
    await readPots(new QueryClient());
    mockApi({ [POTS]: pots('main', []) });
    expect(await readPots(new QueryClient())).toMatchObject({ pots: [{ name: 'Bills' }] });
  });

  it('stay as they were in each account’s list', async () => {
    const queryClient = new QueryClient();
    const read = async (answer: object) => {
      mockApi({ 'GET /api/pots/all': answer });
      return queryClient.query({ ...queries.potList(), staleTime: 0 });
    };
    await read(list(['Bills'], []));
    expect(await read(list([], ['Fun']))).toEqual(list(['Bills'], ['Fun']));
    expect(await read(list(['New'], []))).toEqual(list(['New'], ['Fun']));
  });
});

const change = (queryClient: QueryClient, finish: Promise<void>) =>
  queryClient.getMutationCache().build(queryClient, { mutationFn: () => finish });

describe('refreshing after a change', () => {
  it('happens at once when it’s the only one', () => {
    const queryClient = new QueryClient();
    const refresh = vi.spyOn(queryClient, 'invalidateQueries');
    refreshOnceQuiet(queryClient, [['budget'], ['rules']]);
    expect(refresh.mock.calls).toEqual([[{ queryKey: ['budget'] }], [{ queryKey: ['rules'] }]]);
  });

  it('waits for the last of several, then covers them all, once', async () => {
    const queryClient = new QueryClient();
    const refresh = vi.spyOn(queryClient, 'invalidateQueries');
    const [first, second] = [
      Promise.withResolvers<undefined>(),
      Promise.withResolvers<undefined>(),
    ];
    const saves = [
      change(queryClient, first.promise).execute(undefined),
      change(queryClient, second.promise).execute(undefined),
    ];
    refreshOnceQuiet(queryClient, [['budget']]);
    refreshOnceQuiet(queryClient, [['rules']]);
    first.resolve(undefined);
    await saves[0];
    expect(refresh).not.toHaveBeenCalled();
    second.resolve(undefined);
    await saves[1];
    expect(refresh.mock.calls).toEqual([[{ queryKey: ['budget'] }], [{ queryKey: ['rules'] }]]);
    await change(queryClient, Promise.resolve()).execute(undefined);
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});

const keptList = ({ from, items }: { from: TransactionFilters; items: unknown[] }) => {
  const { placeholderData } = queries.transactions({ accountId: 'main', query: 'shop' });
  const previous = { pages: [{ items: [] }, { items }], pageParams: [] };
  return (placeholderData as (data: unknown, query: unknown) => unknown)(previous, {
    queryKey: ['transactions', 'list', normalise(from)],
  });
};

describe('a list of transactions', () => {
  it('is told apart only by what narrows or sorts it', () => {
    expect(normalise({ accountId: '', query: '', sort: 'date', order: 'desc' })).toEqual({});
    expect(normalise({ accountId: undefined })).toEqual({});
    expect(normalise({ accountId: 'main', query: 'shop', sort: 'amount' })).toEqual({
      accountId: 'main',
      query: 'shop',
      sort: 'amount',
      order: 'desc',
    });
    expect(normalise({ order: 'asc' })).toEqual({ sort: 'date', order: 'asc' });
  });

  it('shows the last one while it loads, if it was the same account’s and had something in it', () => {
    expect(keptList({ from: { accountId: 'main' }, items: ['one'] })).toBeDefined();
    expect(keptList({ from: { accountId: 'main' }, items: [] })).toBeUndefined();
    expect(keptList({ from: { accountId: 'joint' }, items: ['one'] })).toBeUndefined();
  });

  it('is fetched ahead only for the accounts on show', async () => {
    const shown = { id: 'shown', closed: false, hidden: false };
    const api = mockApi({
      'GET /api/accounts': [
        shown,
        { ...shown, id: 'closed', closed: true },
        { ...shown, id: 'hidden', hidden: true },
      ].map((fields) => ({
        ...account(),
        ...fields,
      })),
      'GET /api/transactions': { items: [], nextCursor: null },
    });
    await prefetchPage(new QueryClient(), '/transactions');
    expect(api.sent('GET', '/api/transactions').map(({ query }) => query.get('accountId'))).toEqual(
      ['shown'],
    );
  });
});

const keptForecast = (scenario: string) => {
  const { placeholderData } = queries.forecast({ months: '12', scenario: 'pay-rise' });
  return (placeholderData as (data: unknown, query: unknown) => unknown)('last', {
    queryKey: ['reports', 'forecast', { months: '3', scenario }],
  });
};

describe('a forecast', () => {
  it('shows the last one while it loads only for the same scenario', () => {
    expect(keptForecast('pay-rise')).toBe('last');
    expect(keptForecast('new-car')).toBeUndefined();
  });
});
