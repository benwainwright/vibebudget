import { computeBudget, type BudgetMonth, type Month } from '@budget/core';
import type { Replies } from './chosen-replies.ts';
import { DOWN } from './refusal.ts';
import { BUDGET, THIS_MONTH, YESTERDAY } from './sample-money.ts';

export const listMonthsAsked = ({ searchParams }: URL) => searchParams.getAll('months').flatMap((months) => months.split(','));

const buildBudgetReplies = (budgetIn: (month: Month) => BudgetMonth): Replies => ({
  [`GET /api/budget/${THIS_MONTH}`]: budgetIn(THIS_MONTH),
  'GET /api/budgets': (address: URL) => listMonthsAsked(address).map((month) => budgetIn(month)),
});

export const NOTHING = { groups: [], categories: [], assignments: [], targets: [], transactions: [] };

export const NEW_BUDGET = {
  ...buildBudgetReplies((month) => computeBudget({ input: NOTHING, month, current: THIS_MONTH })),
  'GET /api/categories': { groups: [], categories: [] },
};

const TOO_MUCH = { date: YESTERDAY, categoryId: 'fun', amount: -9000 };
const OVERSPENT_BUDGET = { ...BUDGET, transactions: [...BUDGET.transactions, TOO_MUCH] };

export const OVERSPENT = buildBudgetReplies((month) => computeBudget({ input: OVERSPENT_BUDGET, month, current: THIS_MONTH }));

export const BUDGET_DOWN = { [`GET /api/budget/${THIS_MONTH}`]: DOWN, 'GET /api/budgets': DOWN };
