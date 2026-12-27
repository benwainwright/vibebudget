import {
  type BudgetInput,
  type Category,
  INCOME_CATEGORY_ID,
  type RecurringTransaction,
} from '#src/index.ts';

export const simpleSchedule = (
  id: string,
  fields: Partial<RecurringTransaction> = {},
): RecurringTransaction => ({
  id,
  name: id,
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
export const category = (id: string, sortOrder = 0): Category => ({
  id,
  groupId: 'g',
  name: id,
  sortOrder,
  hidden: false,
  potId: null,
});
export const simpleBudget = (
  fields: Partial<BudgetInput> & { ids?: string[] } = {},
): BudgetInput => {
  const { ids = ['bills', 'fun'], ...rest } = fields;
  return {
    groups: [{ id: 'g', name: 'Everything', sortOrder: 0, potId: null }],
    categories: ids.map((id, index) => category(id, index)),
    targets: [],
    assignments: [],
    transactions: [],
    ...rest,
  };
};
export const income = (amount: number, date = '2026-12-01') => ({
  date,
  amount,
  categoryId: INCOME_CATEGORY_ID,
});
export const today = '2026-12-16';
