import { DeleteOutlined } from '@ant-design/icons';
import type { Transaction } from '@budget/core';
import { Button } from 'antd';
import { ConfirmPanel } from '#src/components/core/ConfirmPanel/ConfirmPanel.tsx';
import { plural } from './plural.ts';
import type { useBulkActions } from './useBulkActions.ts';

interface BulkDeleteProperties extends Pick<ReturnType<typeof useBulkActions>, 'remove' | 'isDeleting' | 'setIsDeleting'> {
  readonly deletable: Transaction[];
  readonly kept: number;
}

function warningFor(deletable: readonly Transaction[], kept: number): string {
  const fromBank = deletable.filter((transaction) => transaction.source === 'bank').length;
  return [
    ...(kept > 0 ? [`${plural(kept)} will stay, being in an account linked to the bank.`] : []),
    ...(fromBank > 0 ? [`${String(fromBank)} came from the bank, and won’t be imported again if you link the account again.`] : []),
    'This can’t be undone.',
  ].join(' ');
}

export function BulkDelete({ remove, isDeleting, setIsDeleting, deletable, kept }: Readonly<BulkDeleteProperties>) {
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
        title={`Delete ${plural(deletable.length)}?`}
        confirmText="Delete"
        danger
        onConfirm={() => {
          remove.mutate(deletable);
        }}
        onClose={() => {
          setIsDeleting(false);
        }}
      >
        {warningFor(deletable, kept)}
      </ConfirmPanel>
    </>
  );
}
