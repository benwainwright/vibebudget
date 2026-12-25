import { emptyBudget, mockApi } from './harness.tsx';

export const month = '2026-12';

export const budget = (overrides: Record<string, unknown> = {}) => ({
  ...emptyBudget(month),
  readyToAssign: 150_000,
  groups: [
    {
      id: 'g1',
      name: 'Bills',
      assigned: 100_000,
      activity: -90_000,
      available: 10_000,
      categories: [
        {
          id: 'rent',
          name: 'Rent',
          hidden: false,
          target: null,
          targetSetHere: false,
          targetSnoozed: false,
          targetFunded: 0,
          targetRule: null,
          scheduled: [],
          billsShort: 0,
          assigned: 100_000,
          activity: -90_000,
          available: 10_000,
        },
        {
          id: 'water',
          name: 'Water',
          hidden: true,
          target: null,
          targetSetHere: false,
          targetSnoozed: false,
          targetFunded: 0,
          targetRule: null,
          scheduled: [],
          billsShort: 0,
          assigned: 0,
          activity: 0,
          available: 0,
        },
        {
          id: 'power',
          name: 'Power',
          hidden: false,
          target: null,
          targetSetHere: false,
          targetSnoozed: false,
          targetFunded: 0,
          targetRule: null,
          scheduled: [],
          billsShort: 0,
          assigned: 0,
          activity: -500,
          available: -500,
        },
        {
          id: 'phone',
          name: 'Phone',
          hidden: false,
          target: null,
          targetSetHere: false,
          targetSnoozed: false,
          targetFunded: 0,
          targetRule: null,
          scheduled: [],
          billsShort: 0,
          assigned: 0,
          activity: 0,
          available: 0,
        },
      ],
    },
  ],
  ...overrides,
});

export function setup(data: unknown = budget(), extra: Record<string, unknown> = {}) {
  return mockApi({ [`GET /api/budget/${month}`]: data, 'GET /api/accounts': [], ...extra });
}
