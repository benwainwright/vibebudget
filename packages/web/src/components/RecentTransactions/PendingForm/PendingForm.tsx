import type { PendingTransaction, CategoryGroup, Category, Account } from '@budget/core';
import type { TransactionActions } from '../../TransactionRow/useTransactionActions.ts';
import { toChoice, fromChoice } from '../../CategorySelect/category-options.tsx';
import { useState, type FormEvent } from 'react';
import { Flex, Typography, Button } from 'antd';
import { formatDate } from '../../../lib/format.ts';
import { Amount } from '../../Amount/Amount.tsx';
import { CategorySelect } from '../../CategorySelect/CategorySelect.tsx';
import { transferTargets } from '../../TransactionRow/transfer-targets.ts';
import { Muted } from '../../Muted/Muted.tsx';

export function PendingForm({
  payment,
  groups,
  categories,
  accounts,
  actions,
  onDone,
}: {
  payment: PendingTransaction;
  groups: CategoryGroup[];
  categories: Category[];
  accounts: Account[] | undefined;
  actions: TransactionActions;
  onDone: () => void;
}) {
  const before = toChoice(payment.categoryId, payment.transferAccountId);
  const [choice, setChoice] = useState(before);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (choice !== before) actions.categorisePending(payment, fromChoice(choice));
    onDone();
  };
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
