import { account, mockApi } from './harness.tsx';

export const groups = [{ id: 'g1', name: 'Spending', sortOrder: 1 }];

export const categories = [
  { id: 'groceries', groupId: 'g1', name: 'Groceries', sortOrder: 1, hidden: false },
  { id: 'snacks', groupId: 'g1', name: 'Snacks', sortOrder: 2, hidden: false },
];

export const londis = {
  id: 'r1',
  name: 'Londis',
  sortOrder: 1,
  enabled: true,
  query: 'payee ~~ londis and direction = out and amount >= 20.00 and amount <= 30.00',
  categoryId: 'groceries',
  payee: null,
  memo: null,
};

export const coffee = {
  id: 'r2',
  name: 'Coffee',
  sortOrder: 2,
  enabled: false,
  query: 'payee ~ coffee',
  categoryId: 'snacks',
  payee: null,
  memo: null,
};

export const tesco = {
  id: 'r3',
  name: 'Tesco',
  sortOrder: 3,
  enabled: true,
  query: 'payee = "TESCO STORES 123"',
  categoryId: null,
  transferAccountId: null,
  payee: 'Tesco',
  memo: null,
};

export const atm = {
  id: 'r4',
  name: 'Cash',
  sortOrder: 4,
  enabled: true,
  query: 'payee ~ atm',
  categoryId: 'transfer',
  transferAccountId: 'acc-2',
  payee: null,
  memo: null,
};

const wages = {
  ...atm,
  id: 'r5',
  name: 'Wages',
  query: 'payee ~ acme',
  categoryId: 'income',
  transferAccountId: null,
};

export function setup(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/accounts': [account(), account({ id: 'acc-2', name: 'Savings' })],
    'GET /api/categories': { groups, categories },
    'GET /api/rules': [londis, coffee, tesco, atm, wages],
    ...extra,
  });
}
