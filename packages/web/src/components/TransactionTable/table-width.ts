export const COLUMN_WIDTHS = { pick: 40, date: 120, account: 150, category: 260, amount: 120, balance: 120, actions: 56 };

const PAYEE_MIN = 200;

export const tableWidth = (hasAccount: boolean, hasBalance: boolean) =>
  COLUMN_WIDTHS.pick +
  COLUMN_WIDTHS.date +
  PAYEE_MIN +
  COLUMN_WIDTHS.category +
  COLUMN_WIDTHS.amount +
  COLUMN_WIDTHS.actions +
  (hasAccount ? COLUMN_WIDTHS.account : 0) +
  (hasBalance ? COLUMN_WIDTHS.balance : 0);
