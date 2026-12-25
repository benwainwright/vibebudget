import type { Transaction } from '@budget/core';
import { Popconfirm, Button } from 'antd';
import { plural } from './plural.ts';
import { DeleteOutlined } from '@ant-design/icons';
import type { useBulkActions } from './useBulkActions.ts';

interface BulkDeleteProperties extends Pick<ReturnType<typeof useBulkActions>, 'remove'> {
  readonly selected: Transaction[];
}

export function BulkDelete({ remove, selected }: Readonly<BulkDeleteProperties>) {
  const fromBank = selected.filter((transaction) => transaction.source === 'bank').length;
  return (
    <Popconfirm
      title={`Delete ${plural(selected.length)}?`}
      description={
        fromBank > 0
          ? `${String(fromBank)} came from the bank and won’t be imported again, so balances will no longer match the bank’s.`
          : undefined
      }
      okText="Delete"
      okButtonProps={{ danger: true }}
      onConfirm={() => {
        remove.mutate(selected.map((transaction) => transaction.id));
      }}
    >
      <Button danger icon={<DeleteOutlined aria-hidden />} loading={remove.isPending}>
        Delete
      </Button>
    </Popconfirm>
  );
}
