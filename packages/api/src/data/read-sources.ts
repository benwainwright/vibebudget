import { getValue } from '@budget/core';
import type * as schema from '#src/db/schema.ts';
import type { Repository } from '#src/repository/repository.ts';

type Table = (typeof schema)[keyof typeof schema]['_']['name'];
export type Source = Table | 'payees-not-same' | 'dismissedScheduleSuggestions' | 'dashboard' | 'notifications' | 'monthReviewed';
type ReadSources = {
  readonly [Store in keyof Repository]?: { readonly [Method in keyof Repository[Store]]?: readonly Source[] };
};

export const SCHEDULES = ['recurring_transactions', 'payment_changes'] as const;
export const PAYMENTS = [...SCHEDULES, 'transactions', 'settled_payments'] as const;
export const LEDGER = ['transactions', 'transaction_splits', 'accounts'] as const;
const RECENT = [...LEDGER, 'assignments'] as const;
const BUDGET = [
  ...LEDGER,
  'withdrawal_categories',
  'assignments',
  'category_groups',
  'categories',
  'category_targets',
  'target_snoozes',
  'given_up',
] as const;
const REVIEW = [...BUDGET, ...SCHEDULES, 'settings', 'monthReviewed'] as const;
const PAYEES = ['transactions', 'payee_tags', 'rules'] as const;

export const READ_SOURCES = {
  accessTokens: { listAccessTokens: ['access_tokens'] },
  accounts: {
    listAccounts: ['accounts', 'bank_links', 'transactions', 'withdrawal_categories'],
    listBudgetChangesSince: ['transactions', 'accounts'],
  },
  budget: {
    readBudgetInput: BUDGET,
    listEverydaySpending: [...LEDGER, 'withdrawal_categories'],
    listCategoryActivity: [...LEDGER, 'categories', 'withdrawal_categories', 'assignments'],
  },
  categories: { listGroups: ['category_groups'], listCategories: ['categories'] },
  history: { listBudgetedSince: ['budget_moves', 'auto_budget_runs', 'categories'] },
  payees: {
    listPayees: PAYEES,
    listSimilarPayees: [...PAYEES, 'settings', 'payees-not-same'],
    readPayeeTagMap: ['payee_tags'],
  },
  reports: { readSpendingReport: LEDGER, reportActivity: LEDGER, readPayeeReport: LEDGER, readBalanceReport: ['transactions', 'accounts'] },
  reviews: { readReview: REVIEW, previewReview: REVIEW },
  rules: { listRules: ['rules'] },
  scenarios: { listScenarios: ['scenarios'], getScenario: ['scenarios'] },
  schedulePayments: { listOverdueOptions: PAYMENTS },
  schedules: { listRecurring: SCHEDULES, listRecurringMatches: PAYMENTS },
  settings: {
    getDashboardLayout: ['settings', 'dashboard'],
    getNotificationSettings: ['settings', 'notifications'],
  },
  transactions: {
    listTags: ['transactions'],
    listSearchable: LEDGER,
    listTransactionPage: [...LEDGER, 'categories'],
    toCategorise: ['transactions', 'accounts'],
    listRecentTransactions: RECENT,
  },
  typedIn: {
    listAwaitingBank: ['transactions', 'transaction_splits'],
    pairOptions: ['transactions', 'accounts'],
  },
} as const satisfies ReadSources;

type Reads = typeof READ_SOURCES;
export type Read = { [Store in keyof Reads]: `${Store}.${keyof Reads[Store] & string}` }[keyof Reads];

const SOURCES_BY_READ: Readonly<Record<string, readonly Source[]>> = Object.fromEntries(
  Object.entries<Record<string, readonly Source[]>>(READ_SOURCES).flatMap(([store, methods]) =>
    Object.entries(methods).map(([method, sources]) => [`${store}.${method}`, sources] as const),
  ),
);

export const listSourcesOf = (reads: readonly Read[]): Source[] => [...new Set(reads.flatMap((read) => getValue(SOURCES_BY_READ, read)))];
