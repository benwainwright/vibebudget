import {
  autoBudget,
  type BudgetInput,
  type Category,
  INCOME_CATEGORY_ID,
  type RecurringTransaction,
} from '#src/index.ts';

export const category = ({
  id,
  sortOrder,
  hidden = false,
}: {
  id: string;
  sortOrder: number;
  hidden?: boolean;
}): Category => ({
  id,
  groupId: 'g1',
  name: id,
  sortOrder,
  hidden,
  potId: null,
});

export const target = ({
  categoryId,
  amount,
  month = '2026-01',
}: {
  categoryId: string;
  amount: number | null;
  month?: string;
}) => ({
  categoryId,
  month,
  amount,
});

export const budget = (overrides: Partial<BudgetInput> = {}): BudgetInput => ({
  groups: [{ id: 'g1', name: 'Everything', sortOrder: 1, potId: null }],
  categories: [
    category({ id: 'rent', sortOrder: 1 }),
    category({ id: 'subs', sortOrder: 2 }),
    category({ id: 'phone', sortOrder: 3 }),
    category({ id: 'car', sortOrder: 4 }),
    category({ id: 'groceries', sortOrder: 5 }),
    category({ id: 'old', sortOrder: 6, hidden: true }),
    category({ id: 'fun', sortOrder: 7 }),
  ],
  targets: [
    target({ categoryId: 'phone', amount: 3000 }),
    target({ categoryId: 'groceries', amount: 30_000 }),
  ],
  assignments: [{ month: '2026-12', categoryId: 'groceries', amount: 20_000 }],
  transactions: [
    { date: '2026-12-01', amount: 500_000, categoryId: INCOME_CATEGORY_ID },
    { date: '2026-12-05', amount: -10_000, categoryId: 'groceries' },
  ],
  ...overrides,
});

export const schedule = (
  id: string,
  overrides: Partial<RecurringTransaction>,
): RecurringTransaction => ({
  id,
  name: id,
  nextDate: null,
  frequency: 'monthly',
  categoryId: null,
  query: '',
  sortOrder: 1,
  amount: null,
  anchorDate: null,
  isSalary: false,
  ...overrides,
});

export const schedules = [
  schedule('Salary', {
    amount: 300_000,
    anchorDate: '2026-12-28',
    isSalary: true,
    categoryId: INCOME_CATEGORY_ID,
  }),
  schedule('Rent', { amount: -100_000, anchorDate: '2026-12-20', categoryId: 'rent' }),
  schedule('Netflix', { amount: -1000, anchorDate: '2026-12-16', categoryId: 'subs' }),
  schedule('Phone', { amount: -2000, anchorDate: '2027-01-05', categoryId: 'phone' }),
  schedule('Car tax', {
    frequency: 'once',
    amount: -15_000,
    anchorDate: '2027-01-10',
    categoryId: 'car',
  }),

  schedule('Refund', { amount: 500, anchorDate: '2026-12-20', categoryId: 'fun' }),
  schedule('Unknown', { amount: -500, anchorDate: '2026-12-20' }),
  schedule('Unpriced', { anchorDate: '2026-12-20', categoryId: 'fun' }),
  schedule('Gone', { amount: -500, anchorDate: '2026-12-20', categoryId: 'deleted' }),
];

export const paid = new Map([['Netflix', ['2026-12-15']]]);

export const run = (
  overrides: Partial<BudgetInput>,
  more: Partial<Parameters<typeof autoBudget>[0]> = {},
) =>
  autoBudget({
    budget: budget(overrides),
    schedules: [],
    paid: new Map(),
    today: '2026-12-15',
    ...more,
  });

export const spent = (amount: number) => ({
  date: '2026-12-15',
  amount: -amount,
  categoryId: 'phone',
});

export const transactions = (income: number) => [
  { date: '2026-12-01', amount: income, categoryId: INCOME_CATEGORY_ID },

  { date: '2026-12-05', amount: -35_000, categoryId: 'groceries' },
  { date: '2026-12-06', amount: -2000, categoryId: 'fun' },
];

export const steps = (result: ReturnType<typeof autoBudget>) =>
  result.steps.map((step) => [step.categoryId, step.amount, step.reason.kind]);
