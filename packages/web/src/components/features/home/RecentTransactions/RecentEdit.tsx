import { nameTip } from '#src/lib/tip.ts';
import type { Transaction } from '@budget/core';
import { Button } from 'antd';
import { EditOutlined } from '@ant-design/icons';
import { formatDate } from '#src/lib/format.ts';
import type { useRecentTransactions } from './useRecentTransactions.ts';

interface RecentEditProperties extends Pick<ReturnType<typeof useRecentTransactions>, 'setDialog'> {
  readonly item: Transaction;
}

export function RecentEdit({ setDialog, item }: Readonly<RecentEditProperties>) {
  return (
    <Button
      type="text"
      className="row-action"
      icon={<EditOutlined aria-hidden />}
      {...nameTip(`Edit ${item.payee}, ${formatDate(item.date)}`)}
      onClick={() => {
        setDialog({ kind: 'edit', transaction: item });
      }}
    />
  );
}
