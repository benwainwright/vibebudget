import type { ExpectedPayment } from '@budget/core';
import { useCategories } from '#src/queries/use-queries.ts';
import { isChanged } from './ChangePayment/ChangeForm/is-changed.ts';
import { formatDate, formatMoneyAmount } from '#src/lib/format.ts';
import { getCategoryName } from '#src/lib/labels.ts';
import { Muted } from '#src/components/core/Muted.tsx';

interface ChangedNoteProperties {
  readonly payment: ExpectedPayment;
}

export function ChangedNote({ payment }: ChangedNoteProperties) {
  const categories = useCategories();
  const { date, due, amount, usual, splits } = payment;
  if (!isChanged(payment)) {
    return null;
  }
  const was = [
    ...(date === due ? [] : [formatDate(due)]),
    ...(amount === usual.amount ? [] : [usual.amount === null ? 'any amount' : formatMoneyAmount(usual.amount)]),
  ];
  const parts = splits.map(
    (part) =>
      `${formatMoneyAmount(part.amount)} to ${getCategoryName({ categoryId: part.categoryId, categories: categories.data?.categories ?? [] })}`,
  );
  return (
    <Muted small>
      Just this once
      {was.length > 0 && `, usually ${was.join(' and ')}`}
      {parts.length > 0 && `: ${parts.join(', ')}`}
    </Muted>
  );
}
