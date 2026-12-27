import { PanelForm } from '#src/components/core/PanelForm/PanelForm.tsx';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import type { PendingTransaction, Account } from '@budget/core';
import type { TransactionActions } from '#src/components/domain/transactions/TransactionRow/useTransactionActions.ts';

import { Flex, Typography } from 'antd';
import { formatDate } from '#src/lib/format.ts';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { CategorySelect } from '#src/components/domain/categories/CategorySelect/CategorySelect.tsx';
import { transferTargets } from '#src/components/domain/transactions/TransactionRow/transfer-targets.ts';
import { Muted } from '#src/components/core/Muted.tsx';
import { usePendingForm } from './usePendingForm.ts';

export interface PendingFormProperties {
  readonly payment: PendingTransaction;
  readonly accounts: Account[] | undefined;
  readonly actions: TransactionActions;
  readonly onDone: () => void;
}

export function PendingForm({ payment, accounts, actions, onDone }: PendingFormProperties) {
  const { choice, setChoice, submit } = usePendingForm({ payment, actions, onDone });
  return (
    <PanelForm
      onSubmit={submit}
      aria-label="Edit pending payment"
      buttons={<FormButtons save="Save" entered={[choice]} onCancel={onDone} />}
    >
      <Flex justify="space-between" gap={8}>
        <Typography.Text>{formatDate(payment.date)}</Typography.Text>
        <Amount value={payment.amount} strong />
      </Flex>
      <CategorySelect
        label="Category"
        value={choice}
        transferAccounts={transferTargets(accounts, payment.accountId)}
        onChange={setChoice}
      />
      <Muted small>The bank hasn’t settled this yet. Once it has, you can change everything else about it here too.</Muted>
    </PanelForm>
  );
}
