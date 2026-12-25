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

/** Rows fetched per page of transactions. */
export const TRANSACTION_PAGE_SIZE = 100;

export interface TransactionFilters {
  accountId?: string;
  /** Only transactions a search query matches. */
  q?: string;
  /** Newest first unless given. */
  sort?: TransactionSort;
  order?: SortOrder;
}

/** An amount in the spending report: its half, days and categories, null for no category. */
export interface ReportActivityFilter {
  kind: ReportKind;
  from: IsoDate;
  to: IsoDate;
  categoryIds: (string | null)[];
}

/** True when a list is in the usual order: newest first. */
export const newestFirst = ({ sort = 'date', order = 'desc' }: TransactionFilters) => sort === 'date' && order === 'desc';

/** How to ask the server for a list's order; nothing for the usual order. */
const sortParams = (filters: TransactionFilters) =>
  newestFirst(filters) ? {} : { sort: filters.sort ?? 'date', order: filters.order ?? 'desc' };

/** Drops unset filters and the usual order, so the same list always has the same cache key. */
const normalise = (filters: TransactionFilters): TransactionFilters => {
  const { accountId, q } = filters;
  return {
    ...(accountId ? { accountId } : {}),
    ...(q ? { q } : {}),
    ...sortParams(filters),
  };
};

/** The data each page reads, keyed so that pages share it and prefetches land where pages look. */
/**
 * Pots change only when money moves, and reading them asks the bank, which
 * can be slow or fail. So they're kept for a long time, not looked at again
 * just because the window gets focus, and refreshed after a pot sync or a
 * change to which pots categories use.
 */
const POTS_CACHE = { staleTime: 30 * 60_000, refetchOnWindowFocus: false } as const;

/**
 * The pots last read well, kept on this device apart from the query cache,
 * which each new version of the app starts afresh. So pots that the bank
 * can't give just after an update still show.
 */
function lastPots<T>(cache: QueryClient, queryKey: readonly string[]): T | undefined {
  const saved = localStorage.getItem(`budget.last.${queryKey.join('.')}`);
  return cache.getQueryData<T>(queryKey) ?? (saved ? (JSON.parse(saved) as T) : undefined);
}

function keepPots(queryKey: readonly string[], value: unknown) {
  localStorage.setItem(`budget.last.${queryKey.join('.')}`, JSON.stringify(value));
}

/** What a forecast covers: whole months after this one, or the days between two dates; and the scenario it's of, if not the budget. */
export type ForecastAhead = ({ months: string } | { from: IsoDate; to: IsoDate }) & { scenario?: string };

export const queries = {
  accounts: () => queryOptions({ queryKey: ['accounts'], queryFn: () => unwrap(client.accounts.$get()) }),
  categories: () => queryOptions({ queryKey: ['categories'], queryFn: () => unwrap(client.categories.$get()) }),
  budget: (month: Month) =>
    queryOptions({ queryKey: ['budget', month], queryFn: () => unwrap(client.budget[':month'].$get({ param: { month } })) }),
  // Under the transactions' key, as any change to them can change it. Looked at afresh each time it's opened.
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
  /** Scheduled payments due between two days. Under 'recurring', so whatever changes schedules looks again. */
  upcoming: ({ from, to }: UpcomingRange) =>
    queryOptions({
      queryKey: [...UPCOMING_LISTS, from, to],
      queryFn: () => unwrap(client.recurring.upcoming.$get({ query: { from, to } })),
      // A transaction arriving takes its payment off the list, so it's checked each time it shows.
      staleTime: 0,
    }),
  // Under 'recurring', so anything that changes schedules or brings in transactions looks again.
  // The home page looks only at patterns that started lately; the Scheduled page, when asked, at every transaction.
  // The server keeps each scan for the rest of the day, so asking again each time is cheap.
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
        // Pots don't vanish all at once, so when the bank suddenly says there are none (or can't be
        // reached) for the same account, keep the pots from last time, and what they planned, rather than showing none.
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
  /** Read only when you ask. Under the payees' key, so whatever changes payees while these show checks them again. */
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
      // It sums up everything else, so it's checked each time it shows.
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
        // An account whose pots suddenly can't be read, or come back as none, keeps the ones from last time.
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
  // Typed in by hand and waiting for the bank's to pair with. Looked at afresh each time, as a sync can pair them.
  awaiting: () => queryOptions({ queryKey: ['awaiting'], queryFn: () => unwrap(client.transactions.awaiting.$get()), staleTime: 0 }),
  pairOptions: (id: string) =>
    queryOptions({
      queryKey: ['awaiting', 'options', id],
      queryFn: () => unwrap(client.transactions[':id']['pair-options'].$get({ param: { id } })),
      staleTime: 0,
    }),
  // Looked at afresh each time, as any change to rules, schedules or transactions can change it.
  categoryExplanation: (id: string) =>
    queryOptions({
      queryKey: ['category-explanation', id],
      queryFn: () => unwrap(client.transactions[':id']['category-explanation'].$get({ param: { id } })),
      staleTime: 0,
    }),
  /** The transactions an overdue scheduled payment could be. Under 'recurring', so whatever changes schedules looks again. */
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
      // Any change to the budget, schedules or balances changes it, so it's worked out each time it shows.
      staleTime: 0,
    }),
  scenarios: () => queryOptions({ queryKey: ['scenarios'], queryFn: () => unwrap(client.scenarios.$get()) }),
  /** The budget and schedules a scenario is laid over. Kept apart from the scenarios, and looked at afresh each time one is opened. */
  scenarioBase: () =>
    queryOptions({ queryKey: ['scenario-base'], queryFn: () => unwrap(client.scenarios.base.$get()), staleTime: 0, gcTime: 0 }),
  spending: (from: IsoDate, to: IsoDate) =>
    queryOptions({
      queryKey: ['reports', 'spending', from, to],
      queryFn: () => unwrap(client.reports.spending.$get({ query: { from, to } })),
      // Any change to a transaction can change a report, so it's checked each time it shows.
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
              ...(pageParam ? { cursor: pageParam } : {}),
              ...(filters.accountId ? { accountId: filters.accountId } : {}),
              ...(filters.q ? { q: filters.q } : {}),
              ...sortParams(filters),
            },
          }),
        ),
      initialPageParam: null as string | null,
      getNextPageParam: (last) => last.nextCursor,
    }),
  /** What happened to the budget and pots, newest first. Looked at afresh each time, as almost anything adds to it. */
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
/** Whoever is signed in. */
export const useMe = () => useQuery(queries.me());
export const useBankStatus = () => useQuery(queries.bankStatus());
export const useWebhooks = () => useQuery(queries.webhooks());

/** Makes sure the bank has each account's webhook, now rather than at the daily sync. */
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
export const useScheduleSuggestions = (scope: 'recent' | 'all', enabled = true) =>
  useQuery({ ...queries.scheduleSuggestions(scope), enabled });
export const usePots = () => useQuery(queries.pots());
export const useTags = () => useQuery(queries.tags());
export const usePayees = () => useQuery(queries.payees());
export const useSimilarPayees = (enabled: boolean) => useQuery({ ...queries.similarPayees(), enabled });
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
export const useTransactions = (filters: TransactionFilters, enabled = true) =>
  useInfiniteQuery({ ...queries.transactions(filters), enabled });

/** What each page shows, so it can be fetched before you get there. */
export const ROUTE_DATA: Record<string, (queryClient: QueryClient) => Promise<unknown>[]> = {
  '/': (queryClient) => [queryClient.prefetchQuery(queries.dashboard()), queryClient.prefetchQuery(queries.accounts())],
  '/budget': (queryClient) => [
    ...[-1, 0, 1].map((delta) => queryClient.prefetchQuery(queries.budget(addMonths(currentMonth(), delta)))),
    queryClient.prefetchQuery(queries.categories()),
  ],
  '/accounts': (queryClient) => [queryClient.prefetchQuery(queries.accounts()), queryClient.prefetchQuery(queries.bankStatus())],
  '/transactions': (queryClient) => [
    // Each account's own list, as the page opens on the first and the sidebar opens the rest.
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
  // Worked out afresh each time it shows, so there's no use reading it ahead.
  '/forecast': (queryClient) => [queryClient.prefetchQuery(queries.scenarios())],
  // Read when you open it, as it's rarely looked at.
  '/history': () => [],
};

/** Fetches what every page needs, so moving around the app never waits. Fresh data is left alone. */
export function prefetchEverything(queryClient: QueryClient) {
  return Promise.all(Object.values(ROUTE_DATA).flatMap((load) => load(queryClient)));
}

export interface OptimisticOptions<TInput, TResult> {
  mutationFn: (input: TInput) => Promise<TResult>;
  /** The cached data the write affects. It is refreshed from the server once writes settle. */
  affects: QueryKey[];
  /** Writes with the same scope reach the server one at a time, in order, for ones where a later must win over an earlier. */
  scope?: string;
  /** Changes the cached data as if the write had already worked. */
  update: (queryClient: QueryClient, input: TInput) => void;
}

/**
 * A write that shows its result straight away. The cache is changed first;
 * if the server refuses, the change is rolled back and the error shown.
 * Once no other writes are in flight, the affected data is refetched so the
 * screen settles on what the server holds.
 */
export function useOptimistic<TInput, TResult>(options: OptimisticOptions<TInput, TResult>) {
  const queryClient = useQueryClient();
  const keys = options.affects;
  return useMutation({
    mutationFn: options.mutationFn,
    ...(options.scope ? { scope: { id: options.scope } } : {}),
    onMutate: async (input: TInput) => {
      await Promise.all(keys.map((queryKey) => queryClient.cancelQueries({ queryKey })));
      const snapshot = keys.flatMap((queryKey) => queryClient.getQueriesData({ queryKey }));
      options.update(queryClient, input);
      return { snapshot };
    },
    onError: (error, _input, context) => {
      // There's no context if onMutate threw. That's a bug, but the error still has to show.
      for (const [queryKey, data] of context?.snapshot ?? []) {
        queryClient.setQueryData(queryKey, data);
      }
      notifyError(error);
    },
    onSettled: () => {
      if (keys.some(([key]) => key === 'budget')) schedulePotSync(queryClient);
      // Changes to the budget are listed there.
      refreshOnceQuiet(queryClient, keys.some(([key]) => key === 'budget') ? [...keys, ['history']] : keys);
    },
  });
}

/** What to refetch once no write is in flight, by the cache it's in. */
const waitingToRefresh = new WeakMap<QueryClient, QueryKey[]>();

/**
 * Refetches what a write that has just settled affects. Doing so while another
 * is in flight would briefly undo that one on screen, so it waits for the last.
 */
function refreshOnceQuiet(queryClient: QueryClient, keys: readonly QueryKey[]) {
  const refresh = (all: readonly QueryKey[]) => {
    for (const queryKey of all) void queryClient.invalidateQueries({ queryKey });
  };
  // This one still counts, as it's only just settling.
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

/** How long the budget has to stay still before pots are brought into line with it. */
export const POT_SYNC_DELAY_MS = 10_000;
/** How long the planned moves are shown, with a chance to stop them, before they're made. */
export const POT_CONFIRM_MS = 15_000;
export const POT_NOTICE_ID = 'pot-sync';
const potTimers = new WeakMap<QueryClient, ReturnType<typeof setTimeout>>();

/** Stops a pot sync that is waiting to start or to be confirmed. */
export function stopWaitingPotSync(queryClient: QueryClient) {
  clearTimeout(potTimers.get(queryClient));
  notices.hide(POT_NOTICE_ID);
}

/**
 * Brings the pots into line with the budget once changes stop for a while,
 * so a burst of edits makes one set of transfers. Only when moving money is
 * switched on: otherwise the pots page shows what would move. Real money
 * moves, so the moves are shown first with a chance to stop them, in case
 * an edit was a slip.
 */
export function schedulePotSync(queryClient: QueryClient) {
  stopWaitingPotSync(queryClient);
  potTimers.set(
    queryClient,
    setTimeout(() => void syncPotsIfOn(queryClient), POT_SYNC_DELAY_MS),
  );
}

/** "£20.00 into Bills, £5.00 out of Fun" */
export const describeMoves = (transfers: { name: string; amount: number }[]) =>
  transfers
    .map((move) => (move.amount > 0 ? `${money(move.amount)} into ${move.name}` : `${money(-move.amount)} out of ${move.name}`))
    .join(', ');

async function syncPotsIfOn(queryClient: QueryClient) {
  // Wait for writes still on their way, such as the rest of an auto budget.
  if (queryClient.isMutating() > 0) {
    schedulePotSync(queryClient);
    return;
  }
  // What's been paid from the pots comes in first, so the moves shown allow for it. Failing, they're worked out without.
  const paid = await unwrap(client.pots.payments.$post()).catch(() => null);
  if (paid && paid.imported > 0) await Promise.all(IMPORTED_DATA.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  // Fetched fresh, as the pots page may not have been opened yet.
  const status = await queryClient.fetchQuery({ ...queries.pots(), staleTime: 0 }).catch(() => null);
  if (!status?.settings.enabled || !status.plan || status.plan.transfers.length === 0) return;
  // The buttons can still be pressed while the notice fades away, so only the first press, or the time running out, counts.
  let settled = false;
  const settle = (then: () => void) => () => {
    if (settled) return;
    settled = true;
    stopWaitingPotSync(queryClient);
    then();
  };
  const move = settle(() => void syncPots(queryClient));
  const cancel = settle(() => {
    notifySuccess('Pots left as they are. Use “Sync pots now” in the Monzo pots settings when you’re ready.');
  });
  // Closing the notice only puts it out of the way: the moves are still made when the time is up.
  notices.show({
    key: POT_NOTICE_ID,
    title: `Moving money between pots in ${String(POT_CONFIRM_MS / 1000)} seconds`,
    description: createElement(PotSyncNotice, { moves: describeMoves(status.plan.transfers), onMove: move, onCancel: cancel }),
  });
  potTimers.set(queryClient, setTimeout(move, POT_CONFIRM_MS));
}

type PotSyncResult = Awaited<ReturnType<typeof syncPotsRequest>>;
const syncPotsRequest = () => unwrap(client.pots.sync.$post());

/** Says what a pot sync did: nothing, when nothing needed moving. */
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

/** Moves money between pots now and reports what happened. */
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

/** Says what auto budget did, and what the pot sync after it did. */
export function reportAutoBudget(run: AutoBudgetRun) {
  // You saw this one happen, so it isn't news when the list of runs shows it.
  if (run.id) localStorage.setItem(LAST_RUN_KEY, run.id);
  if (run.assigned > 0) notifySuccess(`Auto budget assigned ${money(run.assigned)}`);
  else if (run.freed > 0) notifySuccess(`Auto budget put ${money(run.freed)} back in Ready to Assign`);
  else notifySuccess(run.left > 0 ? 'Every payment and target is already funded' : 'There’s no money to assign');
  reportPotSync(run.pots);
}

/** What auto budget changes, fetched afresh once it has run. */
const AUTO_BUDGET_CHANGES = [['budget'], ['pots'], ['auto-budget-runs'], ['history']];

/** Runs auto budget, then refreshes the budget and pots it changed. */
export function useAutoBudget() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: autoBudgetRequest,
    onSuccess: reportAutoBudget,
    onError: notifyError,
    onSettled: () => Promise.all(AUTO_BUDGET_CHANGES.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
}

/**
 * Re-budget: puts the money `month` hasn't spent back in Ready to Assign and
 * covers its overspending from there, then runs auto budget to share it out again.
 */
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

/** How often to look again while auto budget is running. */
export const RUNNING_POLL_MS = 3000;
/** The newest run of auto budget this device knows has finished. */
const LAST_RUN_KEY = 'budget.lastAutoBudgetRun';

/**
 * Auto budget's recent runs, looked at again every few seconds while one is
 * running. When one this device didn't know of has finished, the budget it
 * changed is fetched afresh.
 */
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

/** Notes that you've seen what auto budget did, up to the run started at `startedAt`. */
export function useMarkAutoBudgetSeen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (startedAt: string) => unwrap(client.budget.auto.runs.seen.$post({ json: { startedAt } })),
    // Only asked once the runs have loaded.
    onMutate: (startedAt) => {
      const current = queryClient.getQueryData<AutoBudgetRuns>(['auto-budget-runs']) as AutoBudgetRuns;
      const unseen = current.runs.filter((run) => run.trigger.kind !== 'manual' && run.startedAt > startedAt).length;
      queryClient.setQueryData<AutoBudgetRuns>(['auto-budget-runs'], { ...current, unseen });
    },
    onError: notifyError,
  });
}

/** The history, looked at again every few seconds while a run of auto budget in it is still going. */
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

/** Everything a bank sync or a rules run can change. */
export const IMPORTED_DATA: QueryKey[] = [
  ['transactions'],
  ['accounts'],
  ['budget'],
  ['recurring'],
  ['pending'],
  ['payees'],
  ['dashboard'],
];

/**
 * Syncs an account with its bank. The outcome is reported from the hook rather
 * than the page, so it still shows if you have moved to another page.
 */
export function useSyncAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: SYNC_KEY,
    mutationFn: (id: string) => unwrap(client.accounts[':id'].sync.$post({ param: { id } })),
    onSuccess: (result) => {
      notifySuccess(`Imported ${String(result.imported)} new transaction${result.imported === 1 ? '' : 's'}`);
      if ('autoBudget' in result) reportAutoBudget(result.autoBudget as AutoBudgetRun);
    },
    onError: notifyError,
    onSettled: () => {
      // New spending changes what each pot should hold.
      schedulePotSync(queryClient);
      return Promise.all(IMPORTED_DATA.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
}

/** The ids of accounts being synced now, wherever the sync was started. */
export const useSyncingAccounts = () =>
  useMutationState({ filters: { mutationKey: SYNC_KEY, status: 'pending' }, select: (m) => m.state.variables as string });
