import { account, mockApi } from './harness.tsx';

const groups = [{ id: 'g1', name: 'Bills', sortOrder: 1 }];

const categories = [{ id: 'rent', groupId: 'g1', name: 'Rent', sortOrder: 1, hidden: false }];

export const rent = {
  id: 's1',
  name: 'Rent',
  frequency: 'monthly',
  categoryId: 'rent',
  query: 'payee ~~ landlord',
  sortOrder: 1,
  amount: -95_000,
  anchorDate: '2026-11-01',
  isSalary: false,
  matched: 3,
  lastDate: '2026-11-01',
  lastAmount: -95_000,
  nextDue: '2026-12-01',
};

export const gym = {
  id: 's2',
  name: 'Gym',
  frequency: 'weekly',
  categoryId: null,
  query: 'day >= 1 and day <= 3',
  sortOrder: 2,
  amount: null,
  anchorDate: null,
  isSalary: false,
  matched: 1,
  lastDate: '2026-12-10',
  lastAmount: -1000,
  nextDue: '2026-12-17',
};

export const netflix = {
  ...gym,
  id: 's3',
  name: 'Netflix',
  matched: 0,
  lastDate: null,
  lastAmount: null,
  nextDue: null,
  query: 'date <= 2026-11-30',
};

export const waiting = {
  ...gym,
  id: 's4',
  name: 'Window cleaner',
  matched: 0,
  lastDate: null,
  lastAmount: null,
  nextDue: null,
};

export function setup(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/accounts': [account()],
    'GET /api/categories': { groups, categories },
    'GET /api/recurring': [rent, gym, netflix, waiting],
    ...extra,
  });
}
