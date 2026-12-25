import {
  addMonths,
  currentMonth,
  type HistoryCursor,
  type HistoryShow,
  type IsoDate,
  type Month,
  NO_CATEGORY,
  type ReportKind,
  type SortOrder,
  type TransactionSort,
} from '@budget/core';
import {
  infiniteQueryOptions,
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { createElement, useEffect } from 'react';
import { client, unwrap } from './api.ts';
import { TRANSACTION_LISTS, UPCOMING_LISTS } from './cache.ts';
import { PotSyncNotice } from './components/PotSyncNotice.tsx';
import { money } from './format.ts';
import { DEFAULT_PRESET, presetRange } from './reportRange.ts';
import { notices, notifyError, notifySuccess } from './notify.ts';
import type { UpcomingRange } from './upcomingRange.ts';

export const TRANSACTION_PAGE_SIZE = 100;

export interface TransactionFilters {
  accountId?: string | undefined;
  q?: string;
  sort?: TransactionSort;
  order?: SortOrder;
}

export interface ReportActivityFilter {
  kind: ReportKind;
  from: IsoDate;
  to: IsoDate;
  categoryIds: (string | null)[];
}

export const isNewestFirst = ({ sort = 'date', order = 'desc' }: TransactionFilters) => sort === 'date' && order === 'desc';

const sortParameters = (filters: TransactionFilters) =>
  isNewestFirst(filters) ? {} : { sort: filters.sort ?? 'date', order: filters.order ?? 'desc' };

const normalise = (filters: TransactionFilters): TransactionFilters => {
  const { accountId, q: query } = filters;
  return {
    ...(accountId && { accountId }),
    ...(query && { q: query }),
    ...sortParameters(filters),
  };
};

const POTS_CACHE = { staleTime: 30 * 60_000, refetchOnWindowFocus: false } as const;

function lastPots<T>(cache: QueryClient, queryKey: readonly string[]): T | undefined {
  const saved = localStorage.getItem(`budget.last.${queryKey.join('.')}`);
  return cache.getQueryData<T>(queryKey) ?? (saved ? (JSON.parse(saved) as T) : undefined);
}

function keepPots(queryKey: readonly string[], value: unknown) {
  localStorage.setItem(`budget.last.${queryKey.join('.')}`, JSON.stringify(value));
}

export type ForecastAhead = ({ months: string } | { from: IsoDate; to: IsoDate }) & { scenario?: string };

export const queries = {
  accounts: () => queryOptions({ queryKey: ['accounts'], queryFn: () => unwrap(client.accounts.$get()) }),
  categories: () => queryOptions({ queryKey: ['categories'], queryFn: () => unwrap(client.categories.$get()) }),
  budget: (month: Month) =>
    queryOptions({ queryKey: ['budget', month], queryFn: () => unwrap(client.budget[':month'].$get({ param: { month } })) }),
  categoryActivity: (month: Month, id: string) =>
    queryOptions({
      queryKey: ['transactions', 'category-activity', month, id],
      queryFn: () => unwrap(client.budget[':month'].categories[':id'].activity.$get({ param: { month, id } })),
      staleTime: 0,
    }),
  me: () => queryOptions({ queryKey: ['me'], queryFn: () => unwrap(client.me.$get()) }),
  users: () => queryOptions({ queryKey: ['users'], queryFn: () => unwrap(client.users.$get()) }),
  bankStatus: () => queryOptions({ queryKey: ['bank-status'], queryFn: () => unwrap(client.bank.status.$get()) }),
  webhooks: () => queryOptions({ queryKey: ['webhooks'], queryFn: () => unwrap(client.bank.webhooks.$get()) }),
  rules: () => queryOptions({ queryKey: ['rules'], queryFn: () => unwrap(client.rules.$get()) }),
  recurring: () => queryOptions({ queryKey: ['recurring'], queryFn: () => unwrap(client.recurring.$get()) }),
  upcoming: ({ from, to }: UpcomingRange) =>
    queryOptions({
      queryKey: [...UPCOMING_LISTS, from, to],
      queryFn: () => unwrap(client.recurring.upcoming.$get({ query: { from, to } })),
      staleTime: 0,
    }),
  scheduleSuggestions: (scope: 'recent' | 'all') =>
    queryOptions({
      queryKey: ['recurring', 'suggestions', scope],
      queryFn: () => unwrap(client.recurring.suggestions.$get({ query: { scope } })),
      staleTime: 0,
    }),
  pots: () =>
    queryOptions({
      queryKey: ['pots'],
      queryFn: async ({ client: cache }) => {
        const next = await unwrap(client.pots.$get());
        const previous = lastPots<typeof next>(cache, ['pots']);
        const vanished = next.pots.length === 0 && previous?.pots.length && previous.settings.accountId === next.settings.accountId;
        if (vanished) return { ...next, pots: previous.pots, plan: next.error ? next.plan : previous.plan };
        if (next.pots.length > 0) keepPots(['pots'], next);
        return next;
      },
      ...POTS_CACHE,
    }),
  tags: () => queryOptions({ queryKey: ['tags'], queryFn: () => unwrap(client.tags.$get()) }),
  payees: () => queryOptions({ queryKey: ['payees'], queryFn: () => unwrap(client.payees.$get()), staleTime: 0 }),
  similarPayees: () =>
    queryOptions({
      queryKey: ['payees', 'similar'],
      queryFn: () => unwrap(client.payees.similar.$get()),
      staleTime: 0,
      refetchOnWindowFocus: false,
    }),
  dashboard: () =>
    queryOptions({
      queryKey: ['dashboard'],
      queryFn: () => unwrap(client.dashboard.$get()),
      staleTime: 0,
    }),
  pending: (accountId?: string) =>
    queryOptions({
      queryKey: ['pending', accountId ?? 'all'],
      queryFn: () => unwrap(client.pending.$get({ query: accountId ? { accountId } : {} })),
    }),
  potList: () =>
    queryOptions({
      queryKey: ['pots', 'all'],
      queryFn: async ({ client: cache }) => {
        const next = await unwrap(client.pots.all.$get());
        const previous = lastPots<typeof next>(cache, ['pots', 'all']);
        const accounts = next.accounts.map((group) => {
          const before = previous?.accounts.find((candidate) => candidate.accountId === group.accountId);
          return group.pots.length === 0 && before?.pots.length ? { ...group, pots: before.pots } : group;
        });
        const list = { ...next, accounts };
        keepPots(['pots', 'all'], list);
        return list;
      },
      ...POTS_CACHE,
    }),
  dashboardLayout: () => queryOptions({ queryKey: ['dashboard-layout'], queryFn: () => unwrap(client.settings.dashboard.$get()) }),
  awaiting: () => queryOptions({ queryKey: ['awaiting'], queryFn: () => unwrap(client.transactions.awaiting.$get()), staleTime: 0 }),
  pairOptions: (id: string) =>
    queryOptions({
      queryKey: ['awaiting', 'options', id],
      queryFn: () => unwrap(client.transactions[':id']['pair-options'].$get({ param: { id } })),
      staleTime: 0,
    }),
  categoryExplanation: (id: string) =>
    queryOptions({
      queryKey: ['category-explanation', id],
      queryFn: () => unwrap(client.transactions[':id']['category-explanation'].$get({ param: { id } })),
      staleTime: 0,
    }),
  overdueOptions: (id: string, date: IsoDate) =>
    queryOptions({
      queryKey: ['recurring', 'overdue-options', id, date],
      queryFn: () => unwrap(client.recurring[':id'].payments[':date'].options.$get({ param: { id, date } })),
      staleTime: 0,
    }),
  pendingPairOptions: (id: string) =>
    queryOptions({
      queryKey: ['awaiting', 'pending-options', id],
      queryFn: () => unwrap(client.transactions[':id']['pending-options'].$get({ param: { id } })),
      staleTime: 0,
    }),
  forecast: (ahead: ForecastAhead) =>
    queryOptions({
      queryKey: ['reports', 'forecast', ahead],
      queryFn: () => unwrap(client.reports.forecast.$get({ query: ahead })),
      staleTime: 0,
    }),
  scenarios: () => queryOptions({ queryKey: ['scenarios'], queryFn: () => unwrap(client.scenarios.$get()) }),
  scenarioBase: () =>
    queryOptions({ queryKey: ['scenario-base'], queryFn: () => unwrap(client.scenarios.base.$get()), staleTime: 0, gcTime: 0 }),
  spending: (from: IsoDate, to: IsoDate) =>
    queryOptions({
      queryKey: ['reports', 'spending', from, to],
      queryFn: () => unwrap(client.reports.spending.$get({ query: { from, to } })),
      staleTime: 0,
    }),
  reportActivity: ({ from, to, kind, categoryIds }: ReportActivityFilter) =>
    queryOptions({
      queryKey: ['reports', 'activity', kind, from, to, categoryIds],
      queryFn: () =>
        unwrap(
          client.reports.spending.activity.$get({
            query: { from, to, kind, categories: categoryIds.map((id) => id ?? NO_CATEGORY).join(',') },
          }),
        ),
      staleTime: 0,
    }),
  payeeSpending: (from: IsoDate, to: IsoDate) =>
    queryOptions({
      queryKey: ['reports', 'payees', from, to],
      queryFn: () => unwrap(client.reports.payees.$get({ query: { from, to } })),
      staleTime: 0,
    }),
  transactions: (filters: TransactionFilters) =>
    infiniteQueryOptions({
      queryKey: [...TRANSACTION_LISTS, normalise(filters)],
      queryFn: ({ pageParam }) =>
        unwrap(
          client.transactions.$get({
            query: {
              limit: String(TRANSACTION_PAGE_SIZE),
              ...(pageParam && { cursor: pageParam }),
              ...(filters.accountId && { accountId: filters.accountId }),
              ...(filters.q && { q: filters.q }),
              ...sortParameters(filters),
            },
          }),
        ),
      initialPageParam: null as string | null,
      getNextPageParam: (last) => last.nextCursor,
    }),
  history: (show: HistoryShow) =>
    infiniteQueryOptions({
      queryKey: ['history', show],
      queryFn: ({ pageParam }) => historyRequest({ show, ...pageParam }),
      initialPageParam: null as HistoryCursor | null,
      getNextPageParam: (last) => last.next,
      staleTime: 0,
    }),
};

export const useAccounts = () => useQuery(queries.accounts());
export const useCategories = () => useQuery(queries.categories());
export const useBudget = (month: Month) => useQuery(queries.budget(month));
export const useCategoryActivity = (month: Month, id: string) => useQuery(queries.categoryActivity(month, id));
export const useMe = () => useQuery(queries.me());
export const useBankStatus = () => useQuery(queries.bankStatus());
export const useWebhooks = () => useQuery(queries.webhooks());

export function useCheckWebhooks() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(client.bank.webhooks.check.$post()),
    onSuccess: (statuses) => queryClient.setQueryData(queries.webhooks().queryKey, statuses),
    onError: notifyError,
  });
}
export const useRules = () => useQuery(queries.rules());
export const useRecurring = () => useQuery(queries.recurring());
export const useUpcoming = (range: UpcomingRange) => useQuery(queries.upcoming(range));
export const useScheduleSuggestions = (scope: 'recent' | 'all', isEnabled = true) =>
  useQuery({ ...queries.scheduleSuggestions(scope), enabled: isEnabled });
export const usePots = () => useQuery(queries.pots());
export const useTags = () => useQuery(queries.tags());
export const usePayees = () => useQuery(queries.payees());
export const useSimilarPayees = (isEnabled: boolean) => useQuery({ ...queries.similarPayees(), enabled: isEnabled });
export const useDashboard = () => useQuery(queries.dashboard());
export const usePotList = () => useQuery(queries.potList());
export const usePendingPairOptions = (id: string) => useQuery(queries.pendingPairOptions(id));
export const useOverdueOptions = (id: string, date: IsoDate) => useQuery(queries.overdueOptions(id, date));
export const usePending = (accountId?: string) => useQuery(queries.pending(accountId));
export const useSpending = (from: IsoDate, to: IsoDate) => useQuery(queries.spending(from, to));
export const useReportActivity = (filter: ReportActivityFilter) => useQuery(queries.reportActivity(filter));
export const usePayeeSpending = (from: IsoDate, to: IsoDate) => useQuery(queries.payeeSpending(from, to));
export const useAwaiting = () => useQuery(queries.awaiting());
export const useDashboardLayout = () => useQuery(queries.dashboardLayout());
export const useCategoryExplanation = (id: string) => useQuery(queries.categoryExplanation(id));
export const usePairOptions = (id: string | null) => useQuery({ ...queries.pairOptions(id ?? ''), enabled: id !== null });
export const useForecast = (ahead: ForecastAhead) => useQuery(queries.forecast(ahead));
export const useScenarios = () => useQuery(queries.scenarios());
export const useScenarioBase = () => useQuery(queries.scenarioBase());
export const useTransactions = (filters: TransactionFilters, isEnabled = true) =>
  useInfiniteQuery({ ...queries.transactions(filters), enabled: isEnabled });

export const ROUTE_DATA: Record<string, (queryClient: QueryClient) => Promise<unknown>[]> = {
  '/': (queryClient) => [queryClient.prefetchQuery(queries.dashboard()), queryClient.prefetchQuery(queries.accounts())],
  '/budget': (queryClient) => [
    ...[-1, 0, 1].map((delta) => queryClient.prefetchQuery(queries.budget(addMonths(currentMonth(), delta)))),
    queryClient.prefetchQuery(queries.categories()),
  ],
  '/accounts': (queryClient) => [queryClient.prefetchQuery(queries.accounts()), queryClient.prefetchQuery(queries.bankStatus())],
  '/transactions': (queryClient) => [
    queryClient
      .fetchQuery(queries.accounts())
      .then((accounts) =>
        Promise.all(
          accounts
            .filter((account) => !account.closed && !account.hidden)
            .map((account) => queryClient.prefetchInfiniteQuery(queries.transactions({ accountId: account.id }))),
        ),
      )
      .catch(() => undefined),
    queryClient.prefetchQuery(queries.pending()),
    queryClient.prefetchQuery(queries.tags()),
    queryClient.prefetchQuery(queries.categories()),
    queryClient.prefetchQuery(queries.recurring()),
  ],
  '/settings/rules': (queryClient) => [queryClient.prefetchQuery(queries.rules()), queryClient.prefetchQuery(queries.categories())],
  '/settings/scheduled': (queryClient) => [queryClient.prefetchQuery(queries.recurring()), queryClient.prefetchQuery(queries.categories())],
  '/settings': (queryClient) => [queryClient.prefetchQuery(queries.me())],
  '/settings/pots': (queryClient) => [queryClient.prefetchQuery(queries.pots())],
  '/reports': (queryClient) => {
    const { from, to } = presetRange(DEFAULT_PRESET);
    return [queryClient.prefetchQuery(queries.spending(from, to)), queryClient.prefetchQuery(queries.categories())];
  },
  '/settings/payees': (queryClient) => [queryClient.prefetchQuery(queries.payees())],
  '/forecast': (queryClient) => [queryClient.prefetchQuery(queries.scenarios())],
  '/history': () => [],
};

export function prefetchEverything(queryClient: QueryClient) {
  return Promise.all(Object.values(ROUTE_DATA).flatMap((load) => load(queryClient)));
}

export interface OptimisticOptions<TInput, TResult> {
  mutationFn: (input: TInput) => Promise<TResult>;
  affects: QueryKey[];
  scope?: string;
  update: (queryClient: QueryClient, input: TInput) => void;
}

export function useOptimistic<TInput, TResult>(options: OptimisticOptions<TInput, TResult>) {
  const queryClient = useQueryClient();
  const keys = options.affects;
  return useMutation({
    mutationFn: options.mutationFn,
    ...(options.scope && { scope: { id: options.scope } }),
    onMutate: async (input: TInput) => {
      await Promise.all(keys.map((queryKey) => queryClient.cancelQueries({ queryKey })));
      const snapshot = keys.flatMap((queryKey) => queryClient.getQueriesData({ queryKey }));
      options.update(queryClient, input);
      return { snapshot };
    },
    onError: (error, _input, context) => {
      for (const [queryKey, data] of context?.snapshot ?? []) {
        queryClient.setQueryData(queryKey, data);
      }
      notifyError(error);
    },
    onSettled: () => {
      if (keys.some(([key]) => key === 'budget')) schedulePotSync(queryClient);
      refreshOnceQuiet(queryClient, keys.some(([key]) => key === 'budget') ? [...keys, ['history']] : keys);
    },
  });
}

const waitingToRefresh = new WeakMap<QueryClient, QueryKey[]>();

function refreshOnceQuiet(queryClient: QueryClient, keys: readonly QueryKey[]) {
  const refresh = (all: readonly QueryKey[]) => {
    for (const queryKey of all) void queryClient.invalidateQueries({ queryKey });
  };
  if (queryClient.isMutating() <= 1) {
    refresh(keys);
    return;
  }
  const waiting = waitingToRefresh.get(queryClient);
  if (waiting) {
    waiting.push(...keys);
    return;
  }
  const all = [...keys];
  waitingToRefresh.set(queryClient, all);
  const stop = queryClient.getMutationCache().subscribe(() => {
    if (queryClient.isMutating() > 0) return;
    stop();
    waitingToRefresh.delete(queryClient);
    refresh(all);
  });
}

export const POT_SYNC_DELAY_MS = 10_000;
export const POT_CONFIRM_MS = 15_000;
export const POT_NOTICE_ID = 'pot-sync';
const potTimers = new WeakMap<QueryClient, ReturnType<typeof setTimeout>>();

export function stopWaitingPotSync(queryClient: QueryClient) {
  clearTimeout(potTimers.get(queryClient));
  notices.hide(POT_NOTICE_ID);
}

export function schedulePotSync(queryClient: QueryClient) {
  stopWaitingPotSync(queryClient);
  potTimers.set(
    queryClient,
    setTimeout(() => void syncPotsIfOn(queryClient), POT_SYNC_DELAY_MS),
  );
}

export const describeMoves = (transfers: { name: string; amount: number }[]) =>
  transfers
    .map((move) => (move.amount > 0 ? `${money(move.amount)} into ${move.name}` : `${money(-move.amount)} out of ${move.name}`))
    .join(', ');

async function syncPotsIfOn(queryClient: QueryClient) {
  if (queryClient.isMutating() > 0) {
    schedulePotSync(queryClient);
    return;
  }
  const paid = await unwrap(client.pots.payments.$post()).catch(() => null);
  if (paid && paid.imported > 0) await Promise.all(IMPORTED_DATA.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  const status = await queryClient.fetchQuery({ ...queries.pots(), staleTime: 0 }).catch(() => null);
  if (!status?.settings.enabled || !status.plan || status.plan.transfers.length === 0) return;
  let isSettled = false;
  const settle = (then: () => void) => () => {
    if (isSettled) return;
    isSettled = true;
    stopWaitingPotSync(queryClient);
    then();
  };
  const move = settle(() => void syncPots(queryClient));
  const cancel = settle(() => {
    notifySuccess('Pots left as they are. Use “Sync pots now” in the Monzo pots settings when you’re ready.');
  });
  notices.show({
    key: POT_NOTICE_ID,
    title: `Moving money between pots in ${String(POT_CONFIRM_MS / 1000)} seconds`,
    description: createElement(PotSyncNotice, { moves: describeMoves(status.plan.transfers), onMove: move, onCancel: cancel }),
  });
  potTimers.set(queryClient, setTimeout(move, POT_CONFIRM_MS));
}

type PotSyncResult = Awaited<ReturnType<typeof syncPotsRequest>>;
const syncPotsRequest = () => unwrap(client.pots.sync.$post());

function reportPotSync(result: PotSyncResult | { error: string }) {
  if ('error' in result) {
    notifyError(new Error(`Couldn’t sync pots: ${result.error}`));
    return;
  }
  if (result.busy) {
    notifyError(new Error('Another pot sync is still moving money. Try again in a minute.'));
    return;
  }
  const failed = result.made.find((made) => made.status === 'failed');
  const done = result.made.filter((made) => made.status === 'done').length;
  if (failed) {
    const name = result.plan?.pots.find((pot) => pot.potId === failed.potId)?.name ?? 'a pot';
    notifyError(new Error(`Couldn’t move money for ${name}: ${String(failed.error)}`));
  } else if (done > 0) {
    notifySuccess(`Moved money between ${String(done)} pot${done === 1 ? '' : 's'}`);
  }
}

export async function syncPots(queryClient: QueryClient) {
  try {
    const result = await syncPotsRequest();
    reportPotSync(result);
    return result;
  } catch (error) {
    notifyError(error as Error);
    return null;
  } finally {
    await Promise.all([queries.pots().queryKey, ['history']].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  }
}

const autoBudgetRequest = () => unwrap(client.budget.auto.$post());
export type AutoBudgetRun = Awaited<ReturnType<typeof autoBudgetRequest>>;

export function reportAutoBudget(run: AutoBudgetRun) {
  if (run.id) localStorage.setItem(LAST_RUN_KEY, run.id);
  if (run.assigned > 0) notifySuccess(`Auto budget assigned ${money(run.assigned)}`);
  else if (run.freed > 0) notifySuccess(`Auto budget put ${money(run.freed)} back in Ready to Assign`);
  else notifySuccess(run.left > 0 ? 'Every payment and target is already funded' : 'There’s no money to assign');
  reportPotSync(run.pots);
}

const AUTO_BUDGET_CHANGES = [['budget'], ['pots'], ['auto-budget-runs'], ['history']];

export function useAutoBudget() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: autoBudgetRequest,
    onSuccess: reportAutoBudget,
    onError: notifyError,
    onSettled: () => Promise.all(AUTO_BUDGET_CHANGES.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
}

export function useRebudget() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (month: string) => {
      await unwrap(client.budget[':month']['reset-available'].$post({ param: { month } }));
      return autoBudgetRequest();
    },
    onSuccess: reportAutoBudget,
    onError: notifyError,
    onSettled: () => Promise.all(AUTO_BUDGET_CHANGES.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
}

const autoBudgetRunsRequest = () => unwrap(client.budget.auto.runs.$get());
export type AutoBudgetRuns = Awaited<ReturnType<typeof autoBudgetRunsRequest>>;
export type AutoBudgetRunRecord = AutoBudgetRuns['runs'][number];

export const RUNNING_POLL_MS = 3000;
const LAST_RUN_KEY = 'budget.lastAutoBudgetRun';

export function useAutoBudgetRuns() {
  const queryClient = useQueryClient();
  const runs = useQuery({
    queryKey: ['auto-budget-runs'],
    queryFn: autoBudgetRunsRequest,
    refetchInterval: (query) => (query.state.data?.running ? RUNNING_POLL_MS : false),
  });
  const newest = runs.data?.runs.find((run) => run.status !== 'running')?.id;
  useEffect(() => {
    if (!newest) return;
    const known = localStorage.getItem(LAST_RUN_KEY);
    localStorage.setItem(LAST_RUN_KEY, newest);
    if (known === null || known === newest) return;
    void Promise.all([...IMPORTED_DATA, ['pots'], ['history']].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  }, [newest, queryClient]);
  return runs;
}

export function useMarkAutoBudgetSeen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (startedAt: string) => unwrap(client.budget.auto.runs.seen.$post({ json: { startedAt } })),
    onMutate: (startedAt) => {
      const current = queryClient.getQueryData<AutoBudgetRuns>(['auto-budget-runs']) as AutoBudgetRuns;
      const unseen = current.runs.filter((run) => run.trigger.kind !== 'manual' && run.startedAt > startedAt).length;
      queryClient.setQueryData<AutoBudgetRuns>(['auto-budget-runs'], { ...current, unseen });
    },
    onError: notifyError,
  });
}

export const useHistory = (show: HistoryShow) =>
  useInfiniteQuery({
    ...queries.history(show),
    refetchInterval: (query) =>
      query.state.data?.pages.some((page) => page.entries.some((entry) => entry.kind === 'auto' && entry.run.status === 'running'))
        ? RUNNING_POLL_MS
        : false,
  });
export type HistoryEntry = InferHistory['entries'][number];
type InferHistory = Awaited<ReturnType<typeof historyRequest>>;
const historyRequest = (query: { show: HistoryShow } & Partial<HistoryCursor>) => unwrap(client.history.$get({ query }));

const SYNC_KEY = ['sync-account'];

export const IMPORTED_DATA: QueryKey[] = [
  ['transactions'],
  ['accounts'],
  ['budget'],
  ['recurring'],
  ['pending'],
  ['payees'],
  ['dashboard'],
];

export function useSyncAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: SYNC_KEY,
    mutationFn: (id: string) => unwrap(client.accounts[':id'].sync.$post({ param: { id } })),
    onSuccess: (result) => {
      notifySuccess(`Imported ${String(result.imported)} new transaction${result.imported === 1 ? '' : 's'}`);
      if ('autoBudget' in result) reportAutoBudget(result.autoBudget);
    },
    onError: notifyError,
    onSettled: () => {
      schedulePotSync(queryClient);
      return Promise.all(IMPORTED_DATA.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
}

export const useSyncingAccounts = () =>
  useMutationState({ filters: { mutationKey: SYNC_KEY, status: 'pending' }, select: (mutation) => mutation.state.variables as string });
