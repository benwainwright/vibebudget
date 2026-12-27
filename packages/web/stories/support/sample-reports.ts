import { addMonths, monthRange, sum, type PayeeReport, type ReportActivity } from '@budget/core';
import { CURRENT_ACCOUNT, SHOPPING, THIS_MONTH } from './sample-money.ts';

const MONTHS_BEFORE = 2;

export const REPORT_MONTHS = monthRange(addMonths(THIS_MONTH, -MONTHS_BEFORE), THIS_MONTH);

interface Paid {
  readonly payee: string;
  readonly before: number;
  readonly last: number;
  readonly now: number;
}

const amountsOf = ({ before, last, now }: Paid) => [before, last, now];

const CORNER_SHOP: Paid = { payee: 'Corner Shop', before: 18_200, last: 21_450, now: 2350 };

const PAID: readonly Paid[] = [
  { payee: 'Landlord', before: 95_000, last: 95_000, now: 95_000 },
  CORNER_SHOP,
  { payee: 'Coffee House', before: 1140, last: 0, now: 380 },
];

export const PAYEE_AMOUNTS = amountsOf(CORNER_SHOP);

export const PAYEE_REPORT: PayeeReport = {
  months: REPORT_MONTHS,
  rows: PAID.map((paid) => ({ payee: paid.payee, amounts: amountsOf(paid), total: sum(amountsOf(paid)), count: 3 })),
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
