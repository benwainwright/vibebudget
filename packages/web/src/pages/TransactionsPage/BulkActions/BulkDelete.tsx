import { DeleteOutlined } from '@ant-design/icons';
import type { Transaction } from '@budget/core';
import { Button } from 'antd';
import { ConfirmPanel } from '#src/components/core/ConfirmPanel/ConfirmPanel.tsx';
import { plural } from './plural.ts';
import type { useBulkActions } from './useBulkActions.ts';

interface BulkDeleteProperties extends Pick<ReturnType<typeof useBulkActions>, 'remove' | 'isDeleting' | 'setIsDeleting'> {
  readonly selected: Transaction[];
}

const warningFor = (fromBank: number) =>
  fromBank > 0
    ? `${String(fromBank)} came from the bank and won’t be imported again, so balances will no longer match the bank’s. This can’t be undone.`
    : 'This can’t be undone.';

export function BulkDelete({ remove, isDeleting, setIsDeleting, selected }: Readonly<BulkDeleteProperties>) {
  return (
    <>
      <Button
        danger
        icon={<DeleteOutlined aria-hidden />}
        onClick={() => {
          setIsDeleting(true);
        }}
      >
        Delete
      </Button>
      <ConfirmPanel
        open={isDeleting}
        title={`Delete ${plural(selected.length)}?`}
        confirmText="Delete"
        danger
        onConfirm={() => {
          remove.mutate(selected);
        }}
        onClose={() => {
          setIsDeleting(false);
        }}
      >
        {warningFor(selected.filter((transaction) => transaction.source === 'bank').length)}
      </ConfirmPanel>
    </>
  );
}
