import type { Minor } from './money.ts';
import { addDays, daysBetween, type IsoDate } from './month.ts';
import { PENCE_PER_POUND } from './units.ts';

export const PAIR_DAYS_BEFORE = 1;
export const PAIR_DAYS_AFTER = 10;
export const PAIR_PICK_DAYS = 14;

const FILLER = new Set(['the', 'and', 'ltd', 'limited', 'plc', 'card', 'payment', 'www', 'com', 'co', 'uk', 'store', 'shop']);

const MIN_TELLING_LETTERS = 3;

const squash = (payee: string) => payee.toLowerCase().replace(/[^a-z0-9]/g, '');
const words = (payee: string) =>
  new Set(
    payee
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length >= MIN_TELLING_LETTERS && !FILLER.has(word)),
  );

export function payeesAlike(a: string, b: string): boolean {
  const [x, y] = [squash(a), squash(b)];
  if (x.length < MIN_TELLING_LETTERS || y.length < MIN_TELLING_LETTERS) return false;
  if (x.includes(y) || y.includes(x)) return true;
  const theirs = words(b);
  return [...words(a)].some((word) => theirs.has(word));
}

const ALIKE_SHARE = 0.15;
const ALIKE_LEEWAY: Minor = PENCE_PER_POUND;

export function amountsAlike(a: Minor, b: Minor): boolean {
  if (Math.sign(a) !== Math.sign(b)) return false;
  return Math.abs(a - b) <= Math.max(ALIKE_LEEWAY, Math.round(Math.abs(a) * ALIKE_SHARE));
}

export interface Pairable {
  date: IsoDate;
  amount: Minor;
  payee: string;
}

const SAME_AMOUNT_DAYS = 3;

export function canPairByItself(typed: Pairable & { split: boolean }, bank: Pairable): boolean {
  if (bank.date < addDays(typed.date, -PAIR_DAYS_BEFORE) || bank.date > addDays(typed.date, PAIR_DAYS_AFTER)) return false;
  const alike = payeesAlike(typed.payee, bank.payee);
  if (typed.amount === bank.amount) return alike || bank.date <= addDays(typed.date, SAME_AMOUNT_DAYS);
  return !typed.split && alike && amountsAlike(typed.amount, bank.amount);
}

const DISTANCE_PER_DAY = 100;
const ALIKE_PAYEE_HEAD_START = 100_000;

export function pairDistance(typed: Pairable, bank: Pairable): number {
  const days = Math.abs(daysBetween(typed.date, bank.date));
  return (
    Math.abs(typed.amount - bank.amount) + days * DISTANCE_PER_DAY - (payeesAlike(typed.payee, bank.payee) ? ALIKE_PAYEE_HEAD_START : 0)
  );
}
