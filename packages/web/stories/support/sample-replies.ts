import {
  isMonth,
  monthOf,
  required,
  DASHBOARD_SECTIONS,
  DEFAULT_NOTIFICATION_SETTINGS,
  DEFAULT_POT_SETTINGS,
  type CategoryExplanation,
  type Me,
  type Pot,
  type PotPlan,
  type Rule,
  type ScheduleSuggestion,
} from '@budget/core';
import type { InferResponseType } from 'hono/client';
import type { client } from '#src/api/client.ts';
import {
  ACCOUNTS,
  CATEGORIES,
  CURRENT_ACCOUNT,
  GROUPS,
  NEXT_WEEK,
  PENDING,
  RENT,
  SHOPPING,
  THIS_MONTH,
  TODAY,
  TRANSACTIONS,
  TYPED_IN,
  YESTERDAY,
} from './sample-money.ts';
import { budgetIn, DASHBOARD, FORECAST, PERIOD, UPCOMING } from './sample-budget.ts';
import { PAYEE_REPORT, REPORT_ACTIVITY, REPORT_MONTHS } from './sample-reports.ts';

export const HttpStatus = { NotFound: 404 } as const;

const POTS: Pot[] = [
  { id: 'pot-bills', name: 'Bills', balance: 8000 },
  { id: 'pot-holidays', name: 'Holidays', balance: 15_000 },
];

const POT_PLAN: PotPlan = {
  month: THIS_MONTH,
  pots: [
    {
      potId: 'pot-bills',
      name: 'Bills',
      balance: 8000,
      target: 8000,
      sources: ['Rent', 'Gas and electricity'],
      minimum: 0,
      keptByMinimum: 0,
    },
    { potId: 'pot-holidays', name: 'Holidays', balance: 15_000, target: 20_000, sources: ['Holidays'], minimum: 0, keptByMinimum: 0 },
  ],
  transfers: [{ potId: 'pot-holidays', name: 'Holidays', amount: 5000 }],
  missing: [],
  heldBack: 0,
  overspent: [],
};

export const POT_STATUS: InferResponseType<typeof client.pots.$get> = {
  settings: { ...DEFAULT_POT_SETTINGS, accountId: CURRENT_ACCOUNT.id, enabled: true },
  accounts: [{ id: CURRENT_ACCOUNT.id, name: CURRENT_ACCOUNT.name }],
  pots: POTS,
  plan: POT_PLAN,
  error: null,
};

const POT_LIST: InferResponseType<typeof client.pots.all.$get> = {
  accounts: [{ accountId: CURRENT_ACCOUNT.id, accountName: CURRENT_ACCOUNT.name, pots: POTS, error: null }],
  hiddenPotIds: [],
};

export const RULE: Rule = {
  id: 'corner-shop',
  name: 'Corner Shop',
  sortOrder: 0,
  enabled: true,
  query: 'payee ~~ "corner shop"',
  categoryId: 'food',
  transferAccountId: null,
  payee: null,
  memo: null,
};

const ME: Me = { id: 'me', name: 'Sam', isAdmin: false, createdAt: '2026-01-01T09:00:00Z', ownMonzoClient: true };

const RUNS: InferResponseType<typeof client.budget.auto.runs.$get> = {
  running: false,
  unseen: 1,
  runs: [
    {
      id: 'run',
      trigger: { kind: 'income', via: 'webhook', income: [{ date: TODAY, payee: 'Employer', amount: 210_000 }] },
      status: 'done',
      startedAt: `${TODAY}T08:00:00Z`,
      finishedAt: `${TODAY}T08:00:02Z`,
      error: null,
      outcome: {
        available: 210_000,
        assigned: 103_500,
        left: 106_500,
        periods: [{ start: PERIOD.from, end: PERIOD.to, month: THIS_MONTH }],
        steps: [
          {
            month: THIS_MONTH,
            categoryId: 'rent',
            categoryName: 'Rent',
            amount: 95_000,
            reason: { kind: 'payment', name: 'Landlord', date: `${THIS_MONTH}-01`, cost: 95_000, had: 0 },
          },
          {
            month: THIS_MONTH,
            categoryId: 'power',
            categoryName: 'Gas and electricity',
            amount: 8500,
            reason: { kind: 'payment', name: 'Power Company', date: NEXT_WEEK, cost: 8500, had: 0 },
          },
        ],
        pots: { moves: [{ name: 'Bills', amount: 8000, error: null }], error: null },
      },
    },
  ],
};

export const AUTO_BUDGET_RUN = required(RUNS.runs[0]);

export const SUGGESTIONS: ScheduleSuggestion[] = [
  {
    key: 'music',
    name: 'Music Streaming',
    frequency: 'monthly',
    amount: -1099,
    fixedAmount: true,
    query: 'payee ~~ "music streaming"',
    categoryId: 'fun',
    count: 6,
    firstDate: `${THIS_MONTH}-01`,
    lastDate: YESTERDAY,
    nextDate: NEXT_WEEK,
    examples: [{ id: 'music', date: YESTERDAY, amount: -1099, payee: 'Music Streaming' }],
  },
];

const EXPLANATION: CategoryExplanation = {
  categoryId: 'food',
  rename: null,
  otherLinkedSchedule: null,
  schedules: [],
  rules: [{ id: RULE.id, name: RULE.name, categoryId: 'food', transferAccountId: null, outcome: 'sets-category' }],
  payeeCategoryId: 'food',
  automaticCategoryId: 'food',
  source: 'rule',
};

const PAYEES: InferResponseType<typeof client.payees.$get> = [
  { name: 'Corner Shop', count: 14, lastDate: SHOPPING.date, renamedFrom: 1, tags: ['shops'] },
  { name: 'Coffee House', count: 4, lastDate: YESTERDAY, renamedFrom: 0, tags: [] },
  { name: 'Landlord', count: 3, lastDate: `${THIS_MONTH}-01`, renamedFrom: 0, tags: [] },
];

const REPLIES = new Map<string, unknown>([
  ['GET /api/accounts', ACCOUNTS],
  ['GET /api/me', ME],
  ['GET /api/bank/status', { enabled: true }],
  ['GET /api/categories', { groups: GROUPS, categories: CATEGORIES }],
  ['GET /api/dashboard', DASHBOARD],
  ['GET /api/settings/dashboard', { order: [...DASHBOARD_SECTIONS], hidden: [], categories: ['food'] }],
  ['GET /api/settings/notifications', DEFAULT_NOTIFICATION_SETTINGS],
  ['GET /api/pots', POT_STATUS],
  ['GET /api/pots/all', POT_LIST],
  ['GET /api/recurring', [RENT]],
  ['GET /api/recurring/upcoming', UPCOMING],
  ['GET /api/recurring/suggestions', SUGGESTIONS],
  ['GET /api/transactions', { items: TRANSACTIONS, nextCursor: null }],
  ['GET /api/transactions/awaiting', [TYPED_IN]],
  ['GET /api/pending', [PENDING]],
  ['GET /api/tags', ['party', 'shops']],
  ['GET /api/payees', PAYEES],
  ['GET /api/payees/similar', []],
  ['GET /api/rules', [RULE]],
  ['GET /api/scenarios', []],
  ['GET /api/budget/auto/runs', RUNS],
  ['GET /api/history', { entries: [], next: null }],
  ['GET /api/reports/forecast', FORECAST],
  ['GET /api/reports/spending', { months: REPORT_MONTHS, rows: [], income: [] }],
  ['GET /api/reports/spending/activity', REPORT_ACTIVITY],
  ['GET /api/reports/payees', PAYEE_REPORT],
  [
    'GET /api/access-tokens',
    [{ id: 'laptop', name: 'Laptop', canChange: true, createdAt: '2026-01-01T09:00:00Z', lastUsedAt: `${TODAY}T08:00:00Z` }],
  ],
  ['POST /api/rules/preview', { count: 1, examples: [SHOPPING] }],
]);

const REPLIES_BY_SHAPE: readonly { shape: RegExp; reply: unknown }[] = [
  { shape: /^GET \/api\/transactions\/[^/]+\/pair-options$/, reply: TRANSACTIONS.slice(0, 2) },
  { shape: /^GET \/api\/transactions\/[^/]+\/pending-options$/, reply: [PENDING] },
  { shape: /^GET \/api\/transactions\/[^/]+\/category-explanation$/, reply: EXPLANATION },
  { shape: /^GET \/api\/recurring\/[^/]+\/payments\/[^/]+\/options$/, reply: TRANSACTIONS.slice(0, 2) },
  {
    shape: /^GET \/api\/budget\/[^/]+\/categories\/[^/]+\/activity$/,
    reply: [
      { id: 'shopping', date: SHOPPING.date, payee: 'Corner Shop', amount: SHOPPING.amount, account: CURRENT_ACCOUNT.name, split: false },
    ],
  },
  { shape: /^(?:POST|PUT|PATCH|DELETE) /, reply: { ok: true } },
];

function budgetsFor({ pathname, searchParams }: URL): unknown {
  if (pathname === '/api/budgets') {
    return searchParams
      .getAll('months')
      .flatMap((months) => months.split(','))
      .map((month) => budgetIn(month));
  }
  const month = pathname.replace('/api/budget/', '');
  return isMonth(month) ? budgetIn(monthOf(`${month}-01`)) : undefined;
}

export function replyTo(method: string, address: URL): unknown {
  const asked = `${method} ${address.pathname}`;
  const budgets = method === 'GET' ? budgetsFor(address) : undefined;
  return budgets ?? REPLIES.get(asked) ?? REPLIES_BY_SHAPE.find(({ shape }) => shape.test(asked))?.reply;
}
