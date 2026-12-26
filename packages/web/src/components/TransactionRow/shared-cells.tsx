import type { PendingTransaction, Transaction } from '@budget/core';
import { Amount } from '#src/components/Amount.tsx';
import { formatDate, shortDate } from '#src/lib/format.ts';
import { QuietText } from './QuietText.tsx';
import type { RowContext } from './row-context.ts';

interface SharedCellsInput {
  readonly item: Transaction | PendingTransaction;
  readonly balance: number | undefined;
  readonly context: Pick<RowContext, 'layout' | 'accountName'>;
}

export const runningBalance = (balance: number | undefined) =>
  balance !== undefined && (
    <span data-testid="balance">
      <Amount value={balance} />
    </span>
  );

export const sharedCells = ({ item, balance, context }: SharedCellsInput) => ({
  date: context.layout === 'phone' ? shortDate(item.date) : formatDate(item.date),
  account: context.accountName.get(item.accountId),
  memo: <QuietText kind="memo" text={item.memo} />,
  amount: <Amount value={item.amount} strong />,
  balance: runningBalance(balance),
});
