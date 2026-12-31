import {
  SPLIT_CATEGORY_ID,
  canPairByItself,
  canPairFromAnotherAccount,
  computeFirstDifference,
  pairDistance,
  type Pairable,
} from '@budget/core';
import type { TransactionRow } from './shared.ts';

type PairableInAccount = Pairable & { accountId: string };

export const SHOWN_PAIR_OPTIONS = 20;

type Compare = (first: PairableInAccount, second: PairableInAccount) => number;

const compareByAccount =
  (target: PairableInAccount): Compare =>
  (first, second) =>
    Number(second.accountId === target.accountId) - Number(first.accountId === target.accountId);

const compareByDistance =
  (target: PairableInAccount): Compare =>
  (first, second) =>
    pairDistance(target, first) - pairDistance(target, second);

export const compareLikeliestFirst =
  (target: PairableInAccount): Compare =>
  (first, second) =>
    computeFirstDifference(compareByDistance(target)(first, second), compareByAccount(target)(first, second));

export const compareSameAccountThenNearest =
  (target: PairableInAccount): Compare =>
  (first, second) =>
    computeFirstDifference(compareByAccount(target)(first, second), compareByDistance(target)(first, second));

export function isSurelyTheSame(typed: TransactionRow, bank: PairableInAccount): boolean {
  const entry = { ...typed, split: typed.categoryId === SPLIT_CATEGORY_ID };
  return typed.accountId === bank.accountId ? canPairByItself(entry, bank) : canPairFromAnotherAccount(entry, bank);
}
