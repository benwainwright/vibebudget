import { nameTip } from '#src/lib/tip.ts';
import {
  isPending,
  SPLIT_CATEGORY_ID,
  type PendingTransaction,
  type Transaction,
} from '@budget/core';
import { Button } from 'antd';
import { EditOutlined } from '@ant-design/icons';
import { isSettling } from '#src/cache/settling.ts';
import { formatDate } from '#src/lib/format.ts';
import type { useRecentTransactions } from './useRecentTransactions.ts';

interface RecentEditProperties extends Pick<
  ReturnType<typeof useRecentTransactions>,
  'setPending' | 'setDialog'
> {
  readonly item: Transaction | PendingTransaction;
}

export function RecentEdit({ setPending, setDialog, item }: Readonly<RecentEditProperties>) {
  if (isPending(item) && item.categoryId === SPLIT_CATEGORY_ID) {
    return null;
  }
  return (
    <Button
      type="text"
      className="row-action"
      icon={<EditOutlined aria-hidden />}
      disabled={isSettling(item)}
      {...nameTip(`Edit ${item.payee}, ${formatDate(item.date)}`)}
      onClick={() => {
        if (isPending(item)) {
          setPending(item);
        } else {
          setDialog({ kind: 'edit', transaction: item });
        }
      }}
    />
  );
}
