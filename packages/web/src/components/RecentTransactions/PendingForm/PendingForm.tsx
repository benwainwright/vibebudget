import type { PendingTransaction, CategoryGroup, Category, Account } from '@budget/core';
import type { TransactionActions } from '#src/components/TransactionRow/useTransactionActions.ts';

import { Flex, Typography, Button } from 'antd';
import { formatDate } from '#src/lib/format.ts';
import { Amount } from '#src/components/Amount.tsx';
import { CategorySelect } from '#src/components/CategorySelect/CategorySelect.tsx';
import { transferTargets } from '#src/components/TransactionRow/transfer-targets.ts';
import { Muted } from '#src/components/Muted.tsx';
import { usePendingForm } from './usePendingForm.ts';

export interface PendingFormProperties {
  readonly payment: PendingTransaction;
  readonly groups: CategoryGroup[];
  readonly categories: Category[];
  readonly accounts: Account[] | undefined;
  readonly actions: TransactionActions;
  readonly onDone: () => void;
}

export function PendingForm({ payment, groups, categories, accounts, actions, onDone }: PendingFormProperties) {
  const { choice, setChoice, submit } = usePendingForm({ payment, actions, onDone });
  return (
    <form onSubmit={submit} aria-label="Edit pending payment">
      <Flex vertical gap={16}>
        <Flex justify="space-between" gap={8}>
          <Typography.Text>{formatDate(payment.date)}</Typography.Text>
          <Amount value={payment.amount} strong />
        </Flex>
        <CategorySelect
          label="Category"
          hideLabel={false}
          value={choice}
          groups={groups}
          categories={categories}
          transferAccounts={transferTargets(accounts, payment.accountId)}
          onChange={setChoice}
          offerNone
        />
        <Muted small>The bank hasn’t settled this yet. Once it has, you can change everything else about it here too.</Muted>
        <Flex justify="end">
          <Button type="primary" htmlType="submit">
            Save
          </Button>
        </Flex>
      </Flex>
    </form>
  );
}
