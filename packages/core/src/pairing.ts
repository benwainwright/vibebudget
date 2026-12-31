import type { Minor } from './money.ts';
import { addDays, computeDaysBetween, type IsoDate } from './month.ts';
import { PENCE_PER_POUND } from './units.ts';

export const PAIR_DAYS_BEFORE = 1;

export const PAIR_DAYS_AFTER = 10;

export const PAIR_PICK_DAYS = 14;

const FILLER = new Set(['the', 'and', 'ltd', 'limited', 'plc', 'card', 'payment', 'www', 'com', 'co', 'uk', 'store', 'shop']);

const MIN_TELLING_LETTERS = 3;

const squash = (payee: string) => payee.toLowerCase().replaceAll(/[^a-z0-9]/g, '');
const splitWords = (payee: string) =>
  payee
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= MIN_TELLING_LETTERS && !FILLER.has(word));

export function arePayeesAlike(first: string, second: string): boolean {
  const [squashedFirst, squashedSecond] = [squash(first), squash(second)];
  if (squashedFirst.length < MIN_TELLING_LETTERS || squashedSecond.length < MIN_TELLING_LETTERS) {
    return false;
  }
  if (squashedFirst.includes(squashedSecond) || squashedSecond.includes(squashedFirst)) {
    return true;
  }
  const wordsInSecond = splitWords(second);
  return splitWords(first).some((word) => wordsInSecond.includes(word));
}

const ALIKE_SHARE = 0.15;
const ALIKE_LEEWAY: Minor = PENCE_PER_POUND;

export function areAmountsAlike(first: Minor, second: Minor): boolean {
  return (
    Math.sign(first) === Math.sign(second) && Math.abs(first - second) <= Math.max(ALIKE_LEEWAY, Math.round(Math.abs(first) * ALIKE_SHARE))
  );
}

export interface Pairable {
  date: IsoDate;
  amount: Minor;
  payee: string;
}

const SAME_AMOUNT_DAYS = 3;

export function canPairByItself(typed: Pairable & { split: boolean }, bank: Pairable): boolean {
  if (bank.date < addDays(typed.date, -PAIR_DAYS_BEFORE) || bank.date > addDays(typed.date, PAIR_DAYS_AFTER)) {
    return false;
  }
  const isAlike = arePayeesAlike(typed.payee, bank.payee);
  return typed.amount === bank.amount
    ? isAlike || bank.date <= addDays(typed.date, SAME_AMOUNT_DAYS)
    : !typed.split && isAlike && areAmountsAlike(typed.amount, bank.amount);
}

export const canPairFromAnotherAccount = (typed: Pairable & { split: boolean }, bank: Pairable): boolean =>
  typed.amount === bank.amount && arePayeesAlike(typed.payee, bank.payee) && canPairByItself(typed, bank);

const DISTANCE_PER_DAY = 100;

const ALIKE_PAYEE_HEAD_START = 100_000;

export function pairDistance(typed: Pairable, bank: Pairable): number {
  const days = Math.abs(computeDaysBetween(typed.date, bank.date));
  return (
    Math.abs(typed.amount - bank.amount) + days * DISTANCE_PER_DAY - (arePayeesAlike(typed.payee, bank.payee) ? ALIKE_PAYEE_HEAD_START : 0)
  );
}
