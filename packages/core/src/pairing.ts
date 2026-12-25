import type { Minor } from './money.ts';
import { addDays, daysBetween, type IsoDate } from './month.ts';
import { PENCE_PER_POUND } from './units.ts';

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

/** A name or word shorter than this turns up inside too many others to go by. */
const MIN_TELLING_LETTERS = 3;

const squash = (payee: string) => payee.toLowerCase().replace(/[^a-z0-9]/g, '');
const words = (payee: string) =>
  new Set(
    payee
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length >= MIN_TELLING_LETTERS && !FILLER.has(word)),
  );

/** Whether two payees look like the same place: one inside the other ("Tesco" and "TESCO STORES 2041"), or a word in common. */
export function payeesAlike(a: string, b: string): boolean {
  const [x, y] = [squash(a), squash(b)];
  if (x.length < MIN_TELLING_LETTERS || y.length < MIN_TELLING_LETTERS) return false;
  if (x.includes(y) || y.includes(x)) return true;
  const theirs = words(b);
  return [...words(a)].some((word) => theirs.has(word));
}

/** How far apart two amounts can be, as a share of the one typed in or this much, whichever is more. */
const ALIKE_SHARE = 0.15;
const ALIKE_LEEWAY: Minor = PENCE_PER_POUND;

/** Whether two amounts are near enough to be the same payment: same way, and within 15% or £1 (a tip, a card fee). */
export function amountsAlike(a: Minor, b: Minor): boolean {
  if (Math.sign(a) !== Math.sign(b)) return false;
  return Math.abs(a - b) <= Math.max(ALIKE_LEEWAY, Math.round(Math.abs(a) * ALIKE_SHARE));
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

/** Each day apart counts as much as this difference in amount. */
const DISTANCE_PER_DAY = 100;
/** A payee that looks alike outweighs any likely difference in amount and days. */
const ALIKE_PAYEE_HEAD_START = 100_000;

/** Orders the bank's transactions by how likely each is the one typed in: lowest first. */
export function pairDistance(typed: Pairable, bank: Pairable): number {
  const days = Math.abs(daysBetween(typed.date, bank.date));
  return (
    Math.abs(typed.amount - bank.amount) + days * DISTANCE_PER_DAY - (payeesAlike(typed.payee, bank.payee) ? ALIKE_PAYEE_HEAD_START : 0)
  );
}
