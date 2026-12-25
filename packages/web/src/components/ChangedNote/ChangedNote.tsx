import type { ExpectedPayment } from '@budget/core';
import { useCategories } from '../../queries/use-queries.ts';
import { isChanged } from '../ChangePayment/ChangeForm/ChangeForm.tsx';
import { formatDate, money } from '../../lib/format.ts';
import { categoryName } from '../../lib/labels.ts';
import { Muted } from '../Muted/Muted.tsx';

interface ChangedNoteProperties {
  readonly payment: ExpectedPayment;
}

export function ChangedNote({ payment }: ChangedNoteProperties) {
  const categories = useCategories();
  const { date, due, amount, usual, splits } = payment;
  if (!isChanged(payment)) return null;
  const was = [
    ...(date === due ? [] : [formatDate(due)]),
    ...(amount === usual.amount ? [] : [usual.amount === null ? 'any amount' : money(usual.amount)]),
  ];
  const parts = splits.map(
    (part) => `${money(part.amount)} to ${categoryName({ categoryId: part.categoryId, categories: categories.data?.categories ?? [] })}`,
  );
  return (
    <Muted small>
      Just this once
      {was.length > 0 && `, usually ${was.join(' and ')}`}
      {parts.length > 0 && `: ${parts.join(', ')}`}
    </Muted>
  );
}
