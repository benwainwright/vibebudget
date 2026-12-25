import { useQuery, useInfiniteQuery } from '@tanstack/react-query';
import { queries } from './queries.ts';
import type { ReportActivityFilter, ForecastAhead } from './report-queries.ts';
import type { Month, IsoDate } from '@budget/core';
import type { UpcomingRange } from '#src/lib/upcoming-range.ts';
import type { TransactionFilters } from './transaction-filters.ts';

export const useAccounts = () => useQuery(queries.accounts());

export const useCategories = () => useQuery(queries.categories());

export const useBudget = (month: Month) => useQuery(queries.budget(month));

export const useCategoryActivity = (month: Month, id: string) => useQuery(queries.categoryActivity(month, id));

export const useMe = () => useQuery(queries.me());

export const useBankStatus = () => useQuery(queries.bankStatus());

export const useWebhooks = () => useQuery(queries.webhooks());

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
