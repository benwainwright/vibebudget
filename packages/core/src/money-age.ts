import type { Minor } from './money.ts';
import { monthOf, type IsoDate, type Month } from './month.ts';

/** Money given to a category for a month on a day, or taken back out of it (negative). */
export interface Budgeted {
  date: IsoDate;
  month: Month;
  categoryId: string;
  amount: Minor;
}

type Lot = Omit<Budgeted, 'categoryId'>;

/** Money taken for a payment: how much of it has a known age, and that age in days for each penny, added up. */
export interface Spent {
  amount: Minor;
  pennyDays: number;
}

const daysBetween = (from: IsoDate, to: IsoDate) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/** Takes up to `amount` from the lots that `from` allows, starting at the end `newest` says, and returns what was taken. */
function take(lots: Lot[], amount: Minor, newest: boolean, from: (lot: Lot) => boolean): Lot[] {
  const taken: Lot[] = [];
  let left = amount;
  for (const lot of newest ? [...lots].reverse() : lots) {
    if (left <= 0) break;
    if (!from(lot)) continue;
    const used = Math.min(lot.amount, left);
    lot.amount -= used;
    left -= used;
    taken.push({ ...lot, amount: used });
  }
  return taken;
}

const total = (lots: readonly Lot[]): Minor => lots.reduce((sum, lot) => sum + lot.amount, 0);

/**
 * How old the money in each category is: how long ago it was budgeted.
 *
 * Each category holds lots of money, each with the day it was budgeted and the
 * month it's for. Spending takes the oldest first, and money budgeted for a
 * month still to come isn't touched. Taking money back out of a category takes
 * the newest first.
 *
 * What was budgeted before today is dated from the days recorded. Whatever
 * they don't account for counts as budgeted on the 1st of its month, or the
 * day of the first record for it, or today, whichever comes first.
 */
export class MoneyAges {
  private readonly lots = new Map<string, Lot[]>();

  constructor(assignments: readonly { month: Month; categoryId: string; amount: Minor }[], budgeted: readonly Budgeted[], today: IsoDate) {
    const key = (month: Month, categoryId: string) => `${month} ${categoryId}`;
    const recorded = new Map<string, Lot[]>();
    for (const { categoryId, ...lot } of budgeted) {
      const known = recorded.get(key(lot.month, categoryId)) ?? [];
      recorded.set(key(lot.month, categoryId), known);
      if (lot.amount > 0) known.push(lot);
      else take(known, -lot.amount, true, () => true);
    }
    for (const { month, categoryId, amount } of [...assignments].sort((a, b) => a.month.localeCompare(b.month))) {
      // Only the newest of what was recorded counts, if there's since been less.
      const known = take(recorded.get(key(month, categoryId)) ?? [], Math.max(amount, 0), true, () => true).reverse();
      const date = [`${month}-01`, today, ...known.map((lot) => lot.date)].sort()[0] as IsoDate;
      this.budget(categoryId, { month, date, amount: amount - total(known) });
      for (const lot of known) this.budget(categoryId, lot);
    }
  }

  /** Money going into a category, or back out of it when negative. */
  budget(categoryId: string, lot: Lot): void {
    const lots = this.lots.get(categoryId) ?? [];
    this.lots.set(categoryId, lots);
    if (lot.amount > 0) lots.push(lot);
    else take(lots, -lot.amount, true, ({ month }) => month <= lot.month);
  }

  /** Takes a payment from a category that has `onHand` in it, the oldest money first. */
  spend(categoryId: string, date: IsoDate, amount: Minor, onHand: Minor): Spent {
    const month = monthOf(date);
    const lots = (this.lots.get(categoryId) ?? []).filter((lot) => lot.amount > 0).sort((a, b) => a.date.localeCompare(b.date));
    this.lots.set(categoryId, lots);
    const ready = (lot: Lot) => lot.month <= month;
    // Whatever has gone since, or been put away, was the oldest.
    take(lots, total(lots.filter(ready)) - onHand, false, ready);
    const used = take(lots, amount, false, ready);
    return { amount: total(used), pennyDays: used.reduce((sum, lot) => sum + lot.amount * daysBetween(lot.date, date), 0) };
  }
}
