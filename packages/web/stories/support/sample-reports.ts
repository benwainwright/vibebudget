import {
  addMonths,
  listMonths,
  sum,
  type BalanceReport,
  type PayeeReport,
  type RecurringSummary,
  type ReportActivity,
  type SpendingReport,
} from '@budget/core';
import { CURRENT_ACCOUNT, RENT, SCHEDULES, SHOPPING, THIS_MONTH } from './sample-money.ts';

const MONTHS_BEFORE = 2;

export const REPORT_MONTHS = listMonths(addMonths(THIS_MONTH, -MONTHS_BEFORE), THIS_MONTH);

interface Paid {
  readonly payee: string;
  readonly before: number;
  readonly last: number;
  readonly now: number;
}

const listAmountsOf = ({ before, last, now }: Omit<Paid, 'payee'>) => [before, last, now];

const CORNER_SHOP: Paid = { payee: 'Corner Shop', before: 18_200, last: 21_450, now: 2350 };

const PAID: readonly Paid[] = [
  { payee: 'Landlord', before: 95_000, last: 95_000, now: 95_000 },
  CORNER_SHOP,
  { payee: 'Coffee House', before: 1140, last: 0, now: 380 },
];

export const PAYEE_AMOUNTS = listAmountsOf(CORNER_SHOP);

export const PAYEE_REPORT: PayeeReport = {
  months: REPORT_MONTHS,
  rows: PAID.map((paid) => ({ payee: paid.payee, amounts: listAmountsOf(paid), total: sum(listAmountsOf(paid)), count: 3 })),
};

export const REPORT_ACTIVITY: ReportActivity[] = [
  {
    id: 'shopping',
    transactionId: 'shopping',
    date: SHOPPING.date,
    payee: 'Corner Shop',
    memo: 'Weekly shop',
    account: CURRENT_ACCOUNT.name,
    categoryId: 'food',
    amount: 2350,
  },
];

const buildSpending = ({ categoryId, ...paid }: Omit<Paid, 'payee'> & { categoryId: string }) => ({
  categoryId,
  amounts: listAmountsOf(paid),
  total: sum(listAmountsOf(paid)),
});

export const BALANCES: BalanceReport = {
  months: REPORT_MONTHS,
  accounts: [
    {
      accountId: CURRENT_ACCOUNT.id,
      name: CURRENT_ACCOUNT.name,
      balances: listAmountsOf({ before: 120_400, last: 171_300, now: CURRENT_ACCOUNT.balance }),
    },
    { accountId: 'savings', name: 'Savings', balances: listAmountsOf({ before: 400_000, last: 420_000, now: 440_000 }) },
    { accountId: 'loan', name: 'Car loan', balances: listAmountsOf({ before: -310_000, last: -290_000, now: -270_000 }) },
  ],
};

export const REGULAR: RecurringSummary[] = SCHEDULES.map((schedule) => ({ ...RENT, ...schedule }));

export const SPENDING: SpendingReport = {
  months: REPORT_MONTHS,
  rows: [
    buildSpending({ categoryId: 'rent', before: 95_000, last: 95_000, now: 95_000 }),
    buildSpending({ categoryId: 'power', before: 8200, last: 8500, now: 0 }),
    buildSpending({ categoryId: 'food', before: 31_400, last: 34_250, now: 4350 }),
    buildSpending({ categoryId: 'fun', before: 9800, last: 6100, now: 4000 }),
  ],
  income: [buildSpending({ categoryId: 'income', before: 210_000, last: 210_000, now: 0 })],
};
