import { currentMonth } from '@budget/core';
import { screen, within } from '@testing-library/react';
import { vi } from 'vitest';
import { line as budgetLine } from './budget-lines.ts';
import { account, mockApi } from './harness.tsx';

const groups = [
  { id: 'g1', name: 'Everyday', sortOrder: 1, potId: null },
  { id: 'g2', name: 'Bills', sortOrder: 2, potId: null },
];

const category = ({
  id,
  groupId,
  name,
  sortOrder = 1,
  hidden = false,
}: {
  id: string;
  groupId: string;
  name: string;
  sortOrder?: number;
  hidden?: boolean;
}) => ({
  id,
  groupId,
  name,
  sortOrder,
  hidden,
  potId: null,
});

const categories = [
  category({ id: 'food', groupId: 'g1', name: 'Groceries' }),
  category({ id: 'eat', groupId: 'g1', name: 'Eating out', sortOrder: 2 }),
  category({ id: 'fun', groupId: 'g1', name: 'Fun money', sortOrder: 3 }),
  category({ id: 'old', groupId: 'g1', name: 'Old', sortOrder: 4, hidden: true }),
  category({ id: 'rent', groupId: 'g2', name: 'Rent' }),
];

const line = (id: string, available: number) => budgetLine(id, { available });

const budget = {
  month: currentMonth(),
  groups: [{ categories: [line('food', 30_000), line('eat', -500), line('fun', 5000)] }],
};

export const bankAccount = account({
  id: 'bank',
  name: 'Monzo',
  bank: { status: 'linked' },
});

export const cash = account({ id: 'cash', name: 'Cash' });

export const tx = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  accountId: 'bank',
  date: '2026-12-14',
  amount: -1250,
  payee: id,
  memo: '',
  note: '',
  tags: [],
  categoryId: 'eat',
  transferAccountId: null,
  source: 'manual',
  recurringId: null,
  splits: [],
  awaitingBank: true,
  ...extra,
});

export const base = (extra: Record<string, unknown> = {}) =>
  mockApi({
    'GET /api/accounts': [account({ id: 'closed', closed: true }), cash, bankAccount],
    'GET /api/categories': { groups, categories },
    [`GET /api/budget/${currentMonth()}`]: budget,
    'GET /api/payees': [],
    'GET /api/dashboard': {
      period: { from: '2026-12-01', to: '2026-12-31', fromPay: false },
      billsAtRisk: [],
      upcoming: [],
      toCategorise: [],
      recent: [],
      month: '2026-12',
    },
    'GET /api/transactions/awaiting': [],
    ...extra,
  });

export const phone = () =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));

export const submitButton = async () =>
  within(await screen.findByRole('dialog', { name: 'Add transaction' })).findByRole('button', {
    name: 'Add',
  });
