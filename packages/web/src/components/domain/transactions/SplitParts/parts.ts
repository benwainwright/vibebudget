import { required, sum, toDecimalString, type Minor, type Split } from '@budget/core';
import {
  fromChoice,
  isTransferChoice,
  toChoice,
} from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { positiveAmount } from '#src/lib/positive-amount.ts';
import { CHOOSE_CATEGORY, ENTER_AMOUNT } from '#src/lib/problem-texts.ts';

export interface Part {
  readonly choice: string | null;
  readonly amount: string;
  readonly payee: string;
}

export interface PartProblems {
  readonly category: string | undefined;
  readonly amount: string | undefined;
}

export interface PartsInput {
  readonly parts: readonly Part[];
  readonly total: Minor | null;
}

const blankPart = (choice: string | null = null): Part => ({ choice, amount: '', payee: '' });

export const startSplit = (choice: string | null): Part[] => [blankPart(), blankPart(choice)];

export const withAnotherPart = (parts: readonly Part[]): Part[] => [
  ...parts.slice(0, -1),
  blankPart(),
  ...parts.slice(-1),
];

export const partOf = ({
  categoryId,
  amount,
  ...split
}: Pick<Split, 'categoryId' | 'amount'> & Partial<Split>): Part => ({
  choice: toChoice(categoryId, split.transferAccountId ?? null),
  amount: toDecimalString(Math.abs(amount)),
  payee: split.payee ?? '',
});

const typedAmounts = (parts: readonly Part[]) =>
  parts.slice(0, -1).map((part) => positiveAmount(part.amount));

export const partsAdded = (parts: readonly Part[]): Minor =>
  sum(typedAmounts(parts).map((amount) => amount ?? 0));

export const restOf = ({ parts, total }: PartsInput): Minor | null =>
  total === null ? null : total - partsAdded(parts);

export function partProblems({ parts, total }: PartsInput): PartProblems[] {
  const rest = restOf({ parts, total });
  const amounts = [
    ...typedAmounts(parts).map((amount) => (amount === null ? ENTER_AMOUNT : undefined)),
    rest !== null && rest <= 0 ? 'The other parts leave nothing for this one' : undefined,
  ];
  return parts.map(({ choice }, index) => ({
    category: choice === null ? CHOOSE_CATEGORY : undefined,
    amount: amounts.at(index),
  }));
}

export const areWithoutProblems = (problems: readonly PartProblems[]): boolean =>
  problems.every(({ category, amount }) => category === undefined && amount === undefined);

interface SplitsInput extends PartsInput {
  readonly sign: number;
}

export function splitsFrom({ parts, total, sign }: SplitsInput): Split[] {
  const amounts = [...typedAmounts(parts), restOf({ parts, total })];
  return parts.map(({ choice, payee }, index) => {
    const { categoryId, transferAccountId } = fromChoice(choice);
    return {
      categoryId: required(categoryId),
      transferAccountId,
      amount: sign * required(amounts.at(index)),
      payee: isTransferChoice(choice) ? '' : payee.trim(),
    };
  });
}
