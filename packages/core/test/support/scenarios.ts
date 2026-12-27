import {
  type BudgetInput,
  type Category,
  EMPTY_OVERLAY,
  INCOME_CATEGORY_ID,
  type RecurringTransaction,
  type ScenarioOverlay,
  type ScenarioPayment,
  type ScenarioTarget,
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
  potId: 'pot',
});

export const pay = schedule({
  id: 'Pay',
  isSalary: true,
  amount: 300_000,
  anchorDate: '2026-11-25',
  categoryId: INCOME_CATEGORY_ID,
});

export const rent = schedule({
  id: 'Rent',
  categoryId: 'rent',
  amount: -100_000,
  anchorDate: '2026-12-01',
});

export const budget: BudgetInput = {
  groups: [{ id: 'g1', name: 'Everything', sortOrder: 1, potId: null }],
  categories: [
    category({ id: 'rent', sortOrder: 1 }),
    category({ id: 'food', sortOrder: 2 }),
    category({ id: 'car', sortOrder: 3 }),
    category({ id: 'old', sortOrder: 4, hidden: true }),
  ],
  targets: [
    { categoryId: 'food', month: '2026-12', amount: 40_000 },
    { categoryId: 'food', month: '2027-06', amount: 50_000 },
    {
      categoryId: 'car',
      month: '2026-12',
      amount: 60_000,
      kind: 'yearly',
      dueDate: '2027-11-15',
      unit: 'year',
      mode: 'add',
    },
    { categoryId: 'old', month: '2026-12', amount: 1000 },
  ],
  snoozes: [{ categoryId: 'food', month: '2027-03' }],
  assignments: [],
  transactions: [{ date: '2026-12-01', amount: 200_000, categoryId: INCOME_CATEGORY_ID }],
};

export const target = (fields: Partial<ScenarioTarget>): ScenarioTarget => ({
  categoryId: 'food',
  month: '2027-02',
  until: null,
  amount: 45_000,
  kind: 'monthly',
  mode: 'refill',
  dueDate: null,
  repeat: true,
  every: 1,
  unit: 'month',
  ...fields,
});

export const payment = (fields: Partial<ScenarioPayment>): ScenarioPayment => ({
  id: 'p1',
  name: 'Extra',
  amount: -4000,
  frequency: 'monthly',
  date: '2027-02-10',
  until: null,
  categoryId: 'food',
  isSalary: false,
  fromTarget: false,
  recurringId: null,
  ...fields,
});

export const overlay = (fields: Partial<ScenarioOverlay>): ScenarioOverlay => ({
  ...EMPTY_OVERLAY,
  ...fields,
});
