import type { Account, Transaction } from '@budget/core';
import { Flex, Typography } from 'antd';
import { ConfirmButtons } from '#src/components/ConfirmPanel/ConfirmButtons.tsx';
import { deleteWarning } from '#src/components/TransactionRow/delete-warning.ts';
import { useRemoveTransaction } from '#src/components/TransactionRow/useSettledActions.ts';

interface DeleteDialogProperties {
  readonly transaction: Transaction;
  readonly accounts: Account[] | undefined;
  readonly onClose: () => void;
}

export function DeleteDialog({ transaction, accounts, onClose }: DeleteDialogProperties) {
  const remove = useRemoveTransaction();
  return (
    <Flex vertical gap={16}>
      <Typography.Text>{deleteWarning(transaction, accounts)}</Typography.Text>
      <ConfirmButtons
        danger
        confirmText="Delete"
        cancelText="Keep"
        onClose={onClose}
        onConfirm={() => {
          remove.mutate(transaction);
        }}
      />
    </Flex>
  );
}
