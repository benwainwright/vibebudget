import type { Transaction } from '@budget/core';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { formatDate } from '#src/lib/format.ts';
import { QuietText } from './QuietText.tsx';
import type { RowContext } from './row-context.ts';

interface SharedCellsInput {
  readonly item: Transaction;
  readonly balance: number | undefined;
  readonly context: Pick<RowContext, 'layout' | 'accountName'>;
}

export const buildRunningBalance = (balance: number | undefined) =>
  balance !== undefined && (
    <span data-testid="balance">
      <Amount value={balance} />
    </span>
  );

export const buildSharedCells = ({ item, balance, context }: SharedCellsInput) => ({
  date: formatDate(item.date),
  account: context.accountName.get(item.accountId),
  memo: <QuietText kind="memo" text={item.memo} />,
  amount: <Amount value={item.amount} strong />,
  balance: buildRunningBalance(balance),
});
