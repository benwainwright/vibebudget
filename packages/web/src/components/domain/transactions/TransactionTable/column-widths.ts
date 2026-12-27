import { sum, valueFor, type TransactionColumn } from '@budget/core';

export type ColumnWidths = Partial<Record<TransactionColumn, number>>;

export const PICK_WIDTH = 40;
export const MENU_WIDTH = 56;
export const NARROWEST = 60;

const USUAL_WIDTHS: Record<TransactionColumn, number> = {
  date: 110,
  account: 120,
  payee: 230,
  category: 200,
  memo: 120,
  note: 110,
  amount: 124,
  balance: 115,
};

const KEEPS_ITS_WIDTH = new Set<TransactionColumn>(['date', 'amount', 'balance']);

export const widthOf = (widths: ColumnWidths, column: TransactionColumn) =>
  valueFor(widths, column) ?? valueFor(USUAL_WIDTHS, column);

interface ColumnStylesInput {
  readonly columns: readonly TransactionColumn[];
  readonly widths: ColumnWidths;
  readonly hasMenu: boolean;
}

export function columnStyles({ columns, widths, hasMenu }: ColumnStylesInput) {
  const total = (some: readonly TransactionColumn[]) =>
    sum(some.map((column) => widthOf(widths, column)));
  const taken =
    PICK_WIDTH +
    (hasMenu ? MENU_WIDTH : 0) +
    total(columns.filter((column) => KEEPS_ITS_WIDTH.has(column)));
  const shared = total(columns.filter((column) => !KEEPS_ITS_WIDTH.has(column)));
  return columns.map((column) => {
    const width = widthOf(widths, column);
    const share = `max(${String(NARROWEST)}px, calc((100cqw - ${String(taken)}px) * ${String(width / shared)}))`;
    return { column, width: KEEPS_ITS_WIDTH.has(column) ? `${String(width)}px` : share };
  });
}

interface TradeInput {
  readonly widths: ColumnWidths;
  readonly before: TransactionColumn;
  readonly after: TransactionColumn;
  readonly by: number;
}

export function tradeWidth({ widths, before, after, by }: TradeInput): ColumnWidths {
  const [left, right] = [widthOf(widths, before), widthOf(widths, after)];
  const moved = Math.max(Math.min(by, right - NARROWEST), NARROWEST - left);
  return { ...widths, [before]: left + moved, [after]: right - moved };
}
