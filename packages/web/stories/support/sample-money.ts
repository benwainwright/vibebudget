import {
  addDays,
  addMonths,
  getCurrentMonth,
  type Account,
  type BudgetInput,
  type Category,
  type CategoryGroup,
  type IsoDate,
  type Month,
  type RecurringSummary,
  type RecurringTransaction,
  requirePresent,
  toIsoDate,
  type Transaction,
  TRANSFER_CATEGORY_ID,
  TRANSFER_PAYEE,
} from '@budget/core';

export const TODAY: IsoDate = toIsoDate(new Date());
export const THIS_MONTH: Month = getCurrentMonth();
const LAST_MONTH: Month = addMonths(THIS_MONTH, -1);
const DAYS_IN_A_WEEK = 7;
const MONTHS_TO_SAVE = 6;

const addDaysToNow = (days: number): IsoDate => addDays(TODAY, days);

export const YESTERDAY = addDaysToNow(-1);
export const LAST_WEEK = addDaysToNow(-DAYS_IN_A_WEEK);
export const NEXT_WEEK = addDaysToNow(DAYS_IN_A_WEEK);

const buildAccount = (fields: Pick<Account, 'id' | 'name' | 'balance'> & Partial<Account>): Account => ({
  type: 'current',
  onBudget: true,
  closed: false,
  hidden: false,
  currency: 'GBP',
  bankBalance: fields.balance,
  lastSyncedAt: `${TODAY}T08:00:00Z`,
  bank: null,
  pot: null,
  withdrawalsFrom: null,
  ...fields,
});

export const CURRENT_ACCOUNT = buildAccount({ id: 'current', name: 'Current account', balance: 184_250 });

export const ACCOUNTS: Account[] = [
  CURRENT_ACCOUNT,
  buildAccount({ id: 'savings', name: 'Savings', type: 'savings', balance: 420_000 }),
  buildAccount({ id: 'cash', name: 'Cash', type: 'cash', balance: 3500, bankBalance: null, lastSyncedAt: null }),
  buildAccount({ id: 'old', name: 'Old account', balance: 0, hidden: true }),
];

const group = (fields: Pick<CategoryGroup, 'id' | 'name' | 'sortOrder'>): CategoryGroup => ({ potId: null, ...fields });

export const GROUPS: CategoryGroup[] = [
  group({ id: 'bills', name: 'Bills', sortOrder: 0 }),
  group({ id: 'everyday', name: 'Everyday', sortOrder: 1 }),
  group({ id: 'later', name: 'Saving up', sortOrder: 2 }),
];

const buildCategory = (fields: Pick<Category, 'id' | 'groupId' | 'name' | 'sortOrder'> & Partial<Category>): Category => ({
  hidden: false,
  potId: null,
  ...fields,
});

export const CATEGORIES: Category[] = [
  buildCategory({ id: 'rent', groupId: 'bills', name: 'Rent', sortOrder: 0, potId: 'pot-bills' }),
  buildCategory({ id: 'power', groupId: 'bills', name: 'Gas and electricity', sortOrder: 1, potId: 'pot-bills' }),
  buildCategory({ id: 'food', groupId: 'everyday', name: 'Food', sortOrder: 0 }),
  buildCategory({ id: 'fun', groupId: 'everyday', name: 'Going out', sortOrder: 1 }),
  buildCategory({ id: 'holidays', groupId: 'later', name: 'Holidays', sortOrder: 0, potId: 'pot-holidays' }),
  buildCategory({ id: 'gym', groupId: 'later', name: 'Gym', sortOrder: 1, hidden: true }),
];

export const buildTransaction = (fields: Pick<Transaction, 'id' | 'payee' | 'amount'> & Partial<Transaction>): Transaction => ({
  accountId: CURRENT_ACCOUNT.id,
  date: YESTERDAY,
  memo: '',
  memoByHand: false,
  note: '',
  tags: [],
  categoryId: null,
  categoryByHand: false,
  source: 'bank',
  recurringId: null,
  splits: [],
  transferAccountId: null,
  awaitingBank: false,
  ...fields,
});

export const SHOPPING = buildTransaction({
  id: 'shopping',
  payee: 'Corner Shop',
  amount: -2350,
  categoryId: 'food',
  memo: 'Weekly shop',
  note: 'Party food',
  tags: ['party'],
  balance: 184_250,
});

export const TRANSFERS: Transaction[] = [
  buildTransaction({ id: 'out', payee: TRANSFER_PAYEE, amount: -5000, categoryId: TRANSFER_CATEGORY_ID, transferAccountId: 'savings' }),
  buildTransaction({ id: 'back', payee: TRANSFER_PAYEE, amount: 2000, categoryId: TRANSFER_CATEGORY_ID, transferAccountId: 'cash' }),
];

export const SPLIT = buildTransaction({
  id: 'split',
  payee: 'Department Store',
  amount: -6000,
  categoryId: 'split',
  date: YESTERDAY,
  balance: 189_600,
  splits: [
    { categoryId: 'food', amount: -2000, payee: '', transferAccountId: null },
    { categoryId: 'fun', amount: -4000, payee: '', transferAccountId: null },
  ],
});

export const TRANSACTIONS: Transaction[] = [
  SHOPPING,
  SPLIT,
  buildTransaction({ id: 'coffee', payee: 'Coffee House', amount: -380, date: YESTERDAY, balance: 195_600 }),
  buildTransaction({ id: 'rent', payee: 'Landlord', amount: -95_000, categoryId: 'rent', date: `${THIS_MONTH}-01`, balance: 195_980 }),
  buildTransaction({ id: 'wages', payee: 'Employer', amount: 210_000, categoryId: 'income', date: `${LAST_MONTH}-28`, balance: 290_980 }),
];

export const TYPED_IN = buildTransaction({
  id: 'typed',
  payee: 'Garden Centre',
  amount: -1800,
  categoryId: 'fun',
  date: TODAY,
  source: 'manual',
  awaitingBank: true,
});

export const PENDING = buildTransaction({
  id: 'pending',
  date: TODAY,
  amount: -1250,
  payee: 'Book Shop',
  categoryId: 'fun',
  pending: true,
});

const buildSchedule = (
  fields: Pick<RecurringTransaction, 'id' | 'name' | 'amount' | 'anchorDate' | 'categoryId'> & Partial<RecurringTransaction>,
): RecurringTransaction => ({
  frequency: 'monthly',
  query: `payee ~~ "${fields.name}"`,
  sortOrder: 0,
  nextDate: null,
  isSalary: false,
  ...fields,
});

export const SCHEDULES: RecurringTransaction[] = [
  buildSchedule({ id: 'rent', name: 'Landlord', amount: -95_000, anchorDate: `${LAST_MONTH}-01`, categoryId: 'rent' }),
  buildSchedule({ id: 'power', name: 'Power Company', amount: -8500, anchorDate: NEXT_WEEK, categoryId: 'power' }),
  buildSchedule({ id: 'phone', name: 'Phone Company', amount: -1200, anchorDate: LAST_WEEK, categoryId: 'power' }),
  buildSchedule({ id: 'wages', name: 'Employer', amount: 210_000, anchorDate: `${LAST_MONTH}-28`, categoryId: 'income', isSalary: true }),
];

export const RENT: RecurringSummary = {
  ...requirePresent(SCHEDULES[0]),
  matched: 2,
  lastDate: `${THIS_MONTH}-01`,
  lastAmount: -95_000,
  nextDue: `${addMonths(THIS_MONTH, 1)}-01`,
  next: null,
  settledByHand: null,
};

export const BUDGET: BudgetInput = {
  groups: GROUPS,
  categories: CATEGORIES,
  assignments: [
    { month: THIS_MONTH, categoryId: 'rent', amount: 95_000 },
    { month: THIS_MONTH, categoryId: 'power', amount: 8000 },
    { month: THIS_MONTH, categoryId: 'food', amount: 30_000 },
    { month: THIS_MONTH, categoryId: 'fun', amount: 5000 },
    { month: THIS_MONTH, categoryId: 'holidays', amount: 20_000 },
  ],
  targets: [
    { month: LAST_MONTH, categoryId: 'food', amount: 35_000 },
    {
      month: LAST_MONTH,
      categoryId: 'holidays',
      amount: 120_000,
      kind: 'custom',
      dueDate: `${addMonths(THIS_MONTH, MONTHS_TO_SAVE)}-01`,
      repeat: false,
    },
  ],
  transactions: [
    ...TRANSACTIONS.filter(({ splits }) => splits.length === 0),
    ...SPLIT.splits.map(({ categoryId, amount }) => ({ date: SPLIT.date, categoryId, amount })),
  ],
};
