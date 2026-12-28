import { SPLIT_CATEGORY_ID, canPairByItself, canPairFromAnotherAccount, firstDifference, pairDistance, type Pairable } from '@budget/core';
import type { TransactionRow } from './shared.ts';

type PairableInAccount = Pairable & { accountId: string };

export const SHOWN_PAIR_OPTIONS = 20;

type Compare = (first: PairableInAccount, second: PairableInAccount) => number;

const byAccount =
  (target: PairableInAccount): Compare =>
  (first, second) =>
    Number(second.accountId === target.accountId) - Number(first.accountId === target.accountId);

const byDistance =
  (target: PairableInAccount): Compare =>
  (first, second) =>
    pairDistance(target, first) - pairDistance(target, second);

export const likeliestFirst =
  (target: PairableInAccount): Compare =>
  (first, second) =>
    firstDifference(byDistance(target)(first, second), byAccount(target)(first, second));

export const sameAccountThenNearest =
  (target: PairableInAccount): Compare =>
  (first, second) =>
    firstDifference(byAccount(target)(first, second), byDistance(target)(first, second));

export function isSurelyTheSame(typed: TransactionRow, bank: PairableInAccount): boolean {
  const entry = { ...typed, split: typed.categoryId === SPLIT_CATEGORY_ID };
  return typed.accountId === bank.accountId
    ? canPairByItself(entry, bank)
    : typed.pendingImportId === null && canPairFromAnotherAccount(entry, bank);
}
