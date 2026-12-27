import { CHOOSE_CATEGORY, ENTER_AMOUNT } from '#src/lib/problem-texts.ts';
import { sum, type Minor } from '@budget/core';
import { money } from '#src/lib/format.ts';
import { positiveAmount } from './positive-amount.ts';
import type { Part } from './types.ts';

interface EntryInput {
  total: Minor | null;
  payee: string;
  categoryId: string | null;
  accountId: string | null;
  parts: readonly Part[];
}

const partProblems = ({ categoryId, amount }: Part) => ({
  category: categoryId === null ? CHOOSE_CATEGORY : undefined,
  amount: positiveAmount(amount) === null ? ENTER_AMOUNT : undefined,
});

const leftProblem = (left: Minor): string | undefined => {
  if (left === 0) {
    return undefined;
  }
  return left > 0 ? `${money(left)} still to split` : `${money(-left)} too much`;
};

export const leftToSplit = ({ total, parts }: Pick<EntryInput, 'total' | 'parts'>): Minor =>
  (total ?? 0) - sum(parts.map((part) => positiveAmount(part.amount) ?? 0));

export function findProblems({ total, payee, categoryId, accountId, parts }: EntryInput) {
  const isSplitting = parts.length > 0;
  return {
    amount: total === null ? ENTER_AMOUNT : undefined,
    payee: payee.trim() === '' ? 'Who was it paid to?' : undefined,
    category: !isSplitting && categoryId === null ? CHOOSE_CATEGORY : undefined,
    account: accountId === null ? 'Choose an account' : undefined,
    left: isSplitting && total !== null ? leftProblem(leftToSplit({ total, parts })) : undefined,
    parts: parts.map((part) => partProblems(part)),
  };
}

export function isWithoutProblems({ parts, ...problems }: ReturnType<typeof findProblems>): boolean {
  return [problems, ...parts].every((found) => Object.values(found).every((problem) => problem === undefined));
}
