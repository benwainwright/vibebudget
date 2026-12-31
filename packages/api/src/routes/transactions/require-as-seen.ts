import { getValue, type Transaction, type updateTransactionSchema } from '@budget/core';
import type { z } from 'zod';
import { ChangedElsewhereError } from '#src/errors.ts';

type Changes = z.infer<typeof updateTransactionSchema>;

type SeenChanges = Changes & { was: NonNullable<Changes['was']> };

const DETAILS = [
  ['date', 'date'],
  ['amount', 'amount'],
  ['payee', 'payee'],
  ['memo', 'memo'],
  ['note', 'note'],
  ['tags', 'tags'],
  ['categoryId', 'category'],
  ['transferAccountId', 'transfer'],
] as const;

const isSame = (first: unknown, second: unknown) => JSON.stringify(first) === JSON.stringify(second);

export function requireAsSeen(transaction: Transaction, { was, ...wanted }: SeenChanges): void {
  const changed = DETAILS.filter(
    ([detail]) =>
      getValue(was, detail) !== undefined &&
      !isSame(getValue(transaction, detail), getValue(was, detail)) &&
      !isSame(getValue(transaction, detail), getValue(wanted, detail)),
  );
  if (changed.length > 0) {
    throw new ChangedElsewhereError(`These were changed in the meantime: ${changed.map(([, name]) => name).join(', ')}`);
  }
}
