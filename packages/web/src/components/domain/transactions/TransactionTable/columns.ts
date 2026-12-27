import { TRANSACTION_COLUMNS, type TransactionColumn } from '@budget/core';

export type ListLayout = 'table' | 'two-line' | 'phone';

export const COLUMN_LABELS: Record<TransactionColumn, string> = {
  date: 'Date',
  account: 'Account',
  payee: 'Payee',
  category: 'Category',
  memo: 'Memo',
  note: 'Note',
  amount: 'Amount',
  balance: 'Balance',
};

export const HIDEABLE_COLUMNS = TRANSACTION_COLUMNS.filter((column) => column !== 'payee');

const TWO_LINE_COLUMNS: readonly TransactionColumn[] = [
  'date',
  'payee',
  'category',
  'amount',
  'balance',
];

const PHONE_COLUMNS: readonly TransactionColumn[] = ['payee', 'amount', 'category', 'date'];

interface ShownColumnsInput {
  readonly layout: ListLayout;
  readonly hidden: readonly TransactionColumn[];
  readonly hasAccount: boolean;
  readonly hasBalance: boolean;
}

export function shownColumns({
  layout,
  hidden,
  hasAccount,
  hasBalance,
}: ShownColumnsInput): readonly TransactionColumn[] {
  if (layout === 'phone') {
    return PHONE_COLUMNS;
  }
  if (layout === 'two-line') {
    return TWO_LINE_COLUMNS.filter((column) => column !== 'balance' || hasBalance);
  }
  const unavailable = new Set<TransactionColumn>([
    ...hidden,
    ...(hasAccount ? [] : ['account' as const]),
    ...(hasBalance ? [] : ['balance' as const]),
  ]);
  return TRANSACTION_COLUMNS.filter((column) => !unavailable.has(column));
}
