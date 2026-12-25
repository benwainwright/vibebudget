import { type CategoryExplanation, originalPayee, hasText } from '@budget/core';
import { Typography } from 'antd';
import { Muted } from '#src/components/Muted.tsx';
import type { useWhyCategory, WhyCategoryProperties } from './useWhyCategory.ts';

interface PayeeReasonProperties extends Pick<ReturnType<typeof useWhyCategory>, 'name'>, Pick<WhyCategoryProperties, 'transaction'> {
  readonly why: CategoryExplanation;
}

export function PayeeReason({ name, transaction, why }: Readonly<PayeeReasonProperties>) {
  return (
    <li>
      <Typography.Text strong>The payee’s last category: </Typography.Text>
      {hasText(why.payeeCategoryId)
        ? `${name(why.payeeCategoryId)}, from the last earlier payment to “${originalPayee(transaction)}”.`
        : `no earlier payment to “${originalPayee(transaction)}” has one.`}{' '}
      <Muted small>Used only when nothing above gives a category, and only as the transaction comes in from the bank.</Muted>
    </li>
  );
}
