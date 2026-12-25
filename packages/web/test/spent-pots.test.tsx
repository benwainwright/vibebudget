import type { BudgetMonth } from '@budget/core';
import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { arrangeBudget } from '../src/categoryEdits.ts';
import { account, choose, emptyBudget, findOption, mockApi, renderApp } from './harness.tsx';

const groups = [{ id: 'g', name: 'Savings', sortOrder: 0, potId: null }];
const categories = [{ id: 'invest', groupId: 'g', name: 'Investments', sortOrder: 0, hidden: false, potId: null }];
const roundUps = (spentOn: string | null) =>
  account({
    id: 'round-ups',
    name: 'Round-ups',
    balance: 174,
    onBudget: spentOn === null,
    pot: { accountId: 'acc-1', potId: 'p1', spentOn },
  });
const move = {
  id: 't1',
  accountId: 'acc-1',
  date: '2026-12-23',
  amount: -16,
  payee: 'Round-ups',
  memo: '',
  memoByHand: false,
  note: '',
  tags: [],
  categoryId: 'invest',
  categoryByHand: false,
  source: 'bank',
  recurringId: null,
  splits: [],
  transferAccountId: 'round-ups',
  awaitingBank: false,
  balance: 7425,
};

function setup(spentOn: string | null, more: Record<string, unknown> = {}) {
  let current = spentOn;
  return mockApi({
    'GET /api/accounts': () => [account(), roundUps(current)],
    'GET /api/categories': { groups, categories },
    'GET /api/transactions': { items: [move], nextCursor: null },
    'GET /api/transactions/t1/category-explanation': {
      categoryId: 'invest',
      otherLinkedSchedule: null,
      schedules: [],
      rules: [],
      payeeCategoryId: null,
      automaticCategoryId: null,
      source: 'other',
    },
    'GET /api/pending': [],
    'GET /api/tags': [],
    'GET /api/payees': [],
    'GET /api/recurring': [],
    'PUT /api/accounts/round-ups/spent-on': ({ body }: { body: { categoryId: string | null } }) => {
      current = body.categoryId;
      return roundUps(current);
    },
    ...more,
  });
}

afterEach(() => {
  localStorage.clear();
});

describe('a pot whose money counts as spent', () => {
  it('is set on the pot’s page, by choosing the category', async () => {
    const api = setup(null);
    const { user } = renderApp('/pots/acc-1/p1');
    const sent = () => api.sent('PUT', '/api/accounts/round-ups/spent-on').map((request) => request.body);
    const on = await screen.findByLabelText('Money put in here is spent');
    // On without a category, nothing is saved; off again, there's nothing to undo.
    await user.click(on);
    expect(await screen.findByLabelText('Spent on')).toBeInTheDocument();
    await user.click(on);
    expect(screen.queryByLabelText('Spent on')).not.toBeInTheDocument();
    expect(sent()).toEqual([]);

    await user.click(on);
    await choose(user, document.body, 'Spent on', 'Investments');
    await waitFor(() => {
      expect(sent()).toEqual([{ categoryId: 'invest' }]);
    });
    expect(await screen.findByText(/^This pot is outside the budget/)).toBeInTheDocument();
    await user.click(on);
    await waitFor(() => {
      expect(sent()).toEqual([{ categoryId: 'invest' }, { categoryId: null }]);
    });
    expect(await screen.findByText(/^No part of the budget is kept in this pot/)).toBeInTheDocument();
  }, 20_000);

  it('shows its moves under the category, and says why', async () => {
    setup('invest');
    const { user } = renderApp('/transactions?accountId=acc-1');
    expect(await screen.findByLabelText('Category for Round-ups')).toHaveValue('Investments');
    await user.click((await screen.findAllByRole('button', { name: /^(More|Actions)/ }))[0] as HTMLElement);
    await user.click(await screen.findByText('Why this category?'));
    expect(await screen.findByText(/^Money put in Round-ups counts as spent on Investments\./)).toBeInTheDocument();
  }, 20_000);

  it('isn’t offered to hold the budget’s money', async () => {
    const pots = [
      { id: 'p1', name: 'Round-ups', balance: 174 },
      { id: 'p2', name: 'Rainy day', balance: 0 },
    ];
    const settings = { accountId: 'acc-1', laterPotId: null, enabled: false, rolloverDays: 0, autoBudgetOnIncome: false };
    setup('invest', {
      'GET /api/budget/2026-12': arrangeBudget(emptyBudget('2026-12'), { groups, categories }),
      'GET /api/pots': { settings, accounts: [{ id: 'acc-1', name: 'Monzo' }], pots, plan: null, error: null, recent: [] },
    });
    const { user } = renderApp('/budget/2026-12');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Edit Savings' })).toBeEnabled();
    });
    await user.click(screen.getByRole('button', { name: 'Edit Savings' }));
    await user.click(await screen.findByLabelText('Pot for Savings', { selector: 'input' }));
    await findOption('Rainy day');
    expect(screen.queryByTitle('Round-ups')).not.toBeInTheDocument();
  }, 20_000);
});
