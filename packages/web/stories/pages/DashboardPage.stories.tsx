import type { Meta, StoryObj } from '@storybook/react-vite';
import { type CategoryPace, computeForecast } from '@budget/core';
import { DashboardPage } from '#src/pages/DashboardPage/DashboardPage.tsx';
import { BUDGET_DOWN, NEW_BUDGET, NOTHING, OVERSPENT } from '#stories/support/budget-replies.ts';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';
import { DASHBOARD, TO_CATEGORISE } from '#stories/support/sample-budget.ts';
import { RENT, THIS_MONTH, TODAY } from '#stories/support/sample-money.ts';
import { REVIEW } from '#stories/support/sample-review.ts';

const RUNNING_OUT: CategoryPace = {
  categoryId: 'food',
  name: 'Food',
  left: 17_200,
  isAfterBills: false,
  perDay: 905,
  short: 12_600,
  runsOutOn: `${THIS_MONTH}-23`,
};

const NEEDS_ATTENTION = {
  ...OVERSPENT,
  'GET /api/dashboard': { ...DASHBOARD, toCategorise: [TO_CATEGORISE], paces: [RUNNING_OUT] },
  'GET /api/recurring': [{ ...RENT, priceRise: { was: -92_000, now: -95_000, since: `${THIS_MONTH}-01`, yearly: 36_000 } }],
};

const NEW = {
  ...NEW_BUDGET,
  'GET /api/accounts': [],
  'GET /api/dashboard': { ...DASHBOARD, billsAtRisk: [], billsDue: [], upcoming: [], recent: [] },
  'GET /api/transactions/awaiting': [],
  'GET /api/recurring': [],
  'GET /api/recurring/upcoming': [],
  'GET /api/recurring/suggestions': [],
  'GET /api/review': { ...REVIEW, suggestions: [] },
  'GET /api/reports/forecast': computeForecast({ today: TODAY, months: 12, opening: 0, recurring: [], matches: [], budget: NOTHING }),
  'GET /api/budget/auto/runs': { running: false, unseen: 0, runs: [] },
};

const FAILED = {
  ...BUDGET_DOWN,
  'GET /api/accounts': DOWN,
  'GET /api/dashboard': DOWN,
  'GET /api/transactions/awaiting': DOWN,
  'GET /api/recurring/suggestions': DOWN,
  'GET /api/review': DOWN,
  'GET /api/reports/forecast': DOWN,
};

const meta = { component: DashboardPage, parameters: onPage({ at: '/' }) } satisfies Meta<typeof DashboardPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const NeedsAttention: Story = { parameters: onPage({ replies: NEEDS_ATTENTION }) };

export const NewBudget: Story = { parameters: onPage({ replies: NEW }) };

export const Failed: Story = { parameters: onPage({ replies: FAILED }) };
