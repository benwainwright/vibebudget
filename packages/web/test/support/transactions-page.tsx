import { account, mockApi, page } from './harness.tsx';

export const groups = [
  { id: 'g1', name: 'Bills', sortOrder: 1, potId: null },
  { id: 'g2', name: 'Empty', sortOrder: 2, potId: null },
];

export const categories = [
  { id: 'rent', groupId: 'g1', name: 'Rent', sortOrder: 1, hidden: false, potId: null },
  { id: 'old', groupId: 'g1', name: 'Old', sortOrder: 2, hidden: true, potId: null },
];

export const transactions = [
  {
    id: 't1',
    accountId: 'acc-1',
    date: '2026-12-02',
    amount: -120_000,
    payee: 'Landlord',
    memo: 'RENT',
    note: '',
    tags: [],
    categoryId: null,
    source: 'bank',
  },
  {
    id: 't2',
    accountId: 'acc-1',
    date: '2026-12-01',
    amount: 250_000,
    payee: 'Employer',
    memo: '',
    note: '',
    tags: [],
    categoryId: 'income',
    source: 'bank',
  },
];

export function setup(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/accounts': [account(), account({ id: 'acc-2', name: 'Savings' })],
    'GET /api/categories': { groups, categories },
    'GET /api/transactions': page(transactions),
    ...extra,
  });
}
