import {
  type BudgetInput,
  type Category,
  INCOME_CATEGORY_ID,
  type RecurringTransaction,
} from '#src/index.ts';

export const schedule = (
  fields: Partial<RecurringTransaction> & { id: string },
): RecurringTransaction => ({
  name: fields.id,
  nextDate: null,
  frequency: 'monthly',
  categoryId: null,
  query: '',
  sortOrder: 0,
  amount: null,
  anchorDate: null,
  isSalary: false,
  ...fields,
});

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

export const recurring = [
  schedule({
    id: 'Pay',
    isSalary: true,
    amount: 300_000,
    anchorDate: '2026-11-25',
    categoryId: INCOME_CATEGORY_ID,
  }),
  schedule({ id: 'Rent', categoryId: 'rent', amount: -150_000, anchorDate: '2026-12-01' }),
  schedule({ id: 'Gym', categoryId: 'gym', amount: -3000, anchorDate: '2026-12-10' }),
  schedule({ id: 'Netflix', amount: -1000, anchorDate: '2026-12-28' }),
  schedule({ id: 'Vague', amount: null, anchorDate: '2026-12-20' }),
];

export const matches = [
  { recurringId: 'Pay', date: '2026-11-25' },
  { recurringId: 'Rent', date: '2026-12-01' },
  { recurringId: null, date: '2026-12-02' },
];

export const budget: BudgetInput = {
  groups: [{ id: 'g1', name: 'Everything', sortOrder: 1, potId: null }],
  categories: [
    category({ id: 'rent', sortOrder: 1 }),
    category({ id: 'gym', sortOrder: 2 }),
    category({ id: 'food', sortOrder: 3 }),
    category({ id: 'car', sortOrder: 4 }),
    category({ id: 'old', sortOrder: 5, hidden: true }),
    category({ id: 'gone', sortOrder: 6 }),
  ],
  targets: [
    {
      categoryId: 'food',
      month: '2026-12',
      amount: 5000,
      kind: 'weekly',
      dueDate: '2026-12-19',
      unit: 'week',
      mode: 'add',
    },
    {
      categoryId: 'car',
      month: '2026-12',
      amount: 400_000,
      kind: 'yearly',
      dueDate: '2027-01-15',
      unit: 'year',
      mode: 'add',
    },

    { categoryId: 'gym', month: '2026-12', amount: 9900 },
    { categoryId: 'gone', month: '2026-11', amount: 9900 },
    { categoryId: 'gone', month: '2026-12', amount: null },
  ],
  assignments: [{ month: '2026-12', categoryId: 'food', amount: 5000 }],
  transactions: [{ date: '2026-12-01', amount: 20_000, categoryId: INCOME_CATEGORY_ID }],
};

export type Target = BudgetInput['targets'][number];

export const setup = (fields: {
  categories: string[];
  targets?: Target[];
  assigned?: Record<string, number>;
  income?: number;
  transactions?: BudgetInput['transactions'];
}): BudgetInput => ({
  groups: budget.groups,
  categories: fields.categories.map((id, index) => category({ id, sortOrder: index })),
  targets: fields.targets ?? [],
  assignments: Object.entries(fields.assigned ?? {}).map(([at, amount]) => {
    const [categoryId, month] = at.split(' ') as [string, string];
    return { categoryId, month, amount };
  }),
  transactions: [
    { date: '2026-11-01', amount: fields.income ?? 0, categoryId: INCOME_CATEGORY_ID },
    ...(fields.transactions ?? []),
  ],
});

export const yearly = ({
  categoryId,
  amount,
  dueDate,
}: {
  categoryId: string;
  amount: number;
  dueDate: string;
}): Target => ({
  categoryId,
  month: '2026-01',
  amount,
  kind: 'yearly',
  dueDate,
  unit: 'year',
  mode: 'add',
});
