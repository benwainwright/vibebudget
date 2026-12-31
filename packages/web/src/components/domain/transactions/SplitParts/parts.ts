import { requirePresent, sum, toDecimalString, type Minor, type Split } from '@budget/core';
import { buildFromChoice, isTransferChoice, toChoice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { findPositiveAmount } from '#src/lib/positive-amount.ts';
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

const buildBlankPart = (choice: string | null = null): Part => ({ choice, amount: '', payee: '' });

export const startSplit = (choice: string | null): Part[] => [buildBlankPart(), buildBlankPart(choice)];

export const withAnotherPart = (parts: readonly Part[]): Part[] => [...parts.slice(0, -1), buildBlankPart(), ...parts.slice(-1)];

export const buildPartOf = ({ categoryId, amount, ...split }: Pick<Split, 'categoryId' | 'amount'> & Partial<Split>): Part => ({
  choice: toChoice(categoryId, split.transferAccountId ?? null),
  amount: toDecimalString(Math.abs(amount)),
  payee: split.payee ?? '',
});

const listTypedAmounts = (parts: readonly Part[]) => parts.slice(0, -1).map((part) => findPositiveAmount(part.amount));

export const computePartsAdded = (parts: readonly Part[]): Minor => sum(listTypedAmounts(parts).map((amount) => amount ?? 0));

export const findRestOf = ({ parts, total }: PartsInput): Minor | null => (total === null ? null : total - computePartsAdded(parts));

export function listPartProblems({ parts, total }: PartsInput): PartProblems[] {
  const rest = findRestOf({ parts, total });
  const amounts = [
    ...listTypedAmounts(parts).map((amount) => (amount === null ? ENTER_AMOUNT : undefined)),
    rest !== null && rest <= 0 ? 'The other parts leave nothing for this one' : undefined,
  ];
  return parts.map(({ choice }, index) => ({ category: choice === null ? CHOOSE_CATEGORY : undefined, amount: amounts.at(index) }));
}

export const areWithoutProblems = (problems: readonly PartProblems[]): boolean =>
  problems.every(({ category, amount }) => category === undefined && amount === undefined);

interface SplitsInput extends PartsInput {
  readonly sign: number;
}

export function listSplitsFrom({ parts, total, sign }: SplitsInput): Split[] {
  const amounts = [...listTypedAmounts(parts), findRestOf({ parts, total })];
  return parts.map(({ choice, payee }, index) => {
    const { categoryId, transferAccountId } = buildFromChoice(choice);
    return {
      categoryId: requirePresent(categoryId),
      transferAccountId,
      amount: sign * requirePresent(amounts.at(index)),
      payee: isTransferChoice(choice) ? '' : payee.trim(),
    };
  });
}
