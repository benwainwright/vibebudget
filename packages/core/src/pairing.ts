import { addDays } from './matching.ts';
import type { Minor } from './money.ts';
import type { IsoDate } from './month.ts';

/**
 * Pairing a transaction you typed in (on your phone, say) with the one the
 * bank sends later, so it isn't counted twice. The bank's amount and date win;
 * your payee, category and split stay.
 */

/** A bank's transaction can be dated this many days before the one typed in (time zones, card holds)… */
export const PAIR_DAYS_BEFORE = 1;
/** …or this many after, as banks can take days to settle a payment. */
export const PAIR_DAYS_AFTER = 10;
/** Pairing by hand offers the bank's transactions from this many days either side. */
export const PAIR_PICK_DAYS = 14;

/** Words that say nothing about who was paid. */
const FILLER = new Set(['the', 'and', 'ltd', 'limited', 'plc', 'card', 'payment', 'www', 'com', 'co', 'uk', 'store', 'shop']);

const squash = (payee: string) => payee.toLowerCase().replace(/[^a-z0-9]/g, '');
const words = (payee: string) =>
  new Set(
    payee
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length >= 3 && !FILLER.has(word)),
  );

/** Whether two payees look like the same place: one inside the other ("Tesco" and "TESCO STORES 2041"), or a word in common. */
export function payeesAlike(a: string, b: string): boolean {
  const [x, y] = [squash(a), squash(b)];
  if (x.length < 3 || y.length < 3) return false;
  if (x.includes(y) || y.includes(x)) return true;
  const theirs = words(b);
  return [...words(a)].some((word) => theirs.has(word));
}

/** Whether two amounts are near enough to be the same payment: same way, and within 15% or £1 (a tip, a card fee). */
export function amountsAlike(a: Minor, b: Minor): boolean {
  if (Math.sign(a) !== Math.sign(b)) return false;
  return Math.abs(a - b) <= Math.max(100, Math.round(Math.abs(a) * 0.15));
}

export interface Pairable {
  date: IsoDate;
  amount: Minor;
  payee: string;
}

/** An exact amount with a payee that looks different pairs only this close in time. */
const SAME_AMOUNT_DAYS = 3;

/**
 * Whether the bank's transaction is surely the one typed in, so they can be
 * paired without asking. It has to be dated from the day before to ten days
 * after, and then either have the same amount and a payee that looks alike
 * (or, failing that, be within three days), or an amount near enough (not
 * for a split, whose parts would stop adding up) and a payee that looks alike.
 */
export function canPairByItself(typed: Pairable & { split: boolean }, bank: Pairable): boolean {
  if (bank.date < addDays(typed.date, -PAIR_DAYS_BEFORE) || bank.date > addDays(typed.date, PAIR_DAYS_AFTER)) return false;
  const alike = payeesAlike(typed.payee, bank.payee);
  if (typed.amount === bank.amount) return alike || bank.date <= addDays(typed.date, SAME_AMOUNT_DAYS);
  return !typed.split && alike && amountsAlike(typed.amount, bank.amount);
}

/** Orders the bank's transactions by how likely each is the one typed in: lowest first. */
export function pairDistance(typed: Pairable, bank: Pairable): number {
  const days = Math.abs(Date.parse(bank.date) - Date.parse(typed.date)) / 86_400_000;
  return Math.abs(typed.amount - bank.amount) + days * 100 - (payeesAlike(typed.payee, bank.payee) ? 100_000 : 0);
}
