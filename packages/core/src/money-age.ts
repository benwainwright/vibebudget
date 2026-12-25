import type { Minor } from './money.ts';
import { daysBetween, monthOf, type IsoDate, type Month } from './month.ts';

export interface Budgeted {
  date: IsoDate;
  month: Month;
  categoryId: string;
  amount: Minor;
}

type Lot = Omit<Budgeted, 'categoryId'>;

export interface Spent {
  amount: Minor;
  pennyDays: number;
}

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
      const known = take(recorded.get(key(month, categoryId)) ?? [], Math.max(amount, 0), true, () => true).reverse();
      const date = [`${month}-01`, today, ...known.map((lot) => lot.date)].sort()[0] as IsoDate;
      this.budget(categoryId, { month, date, amount: amount - total(known) });
      for (const lot of known) this.budget(categoryId, lot);
    }
  }

  budget(categoryId: string, lot: Lot): void {
    const lots = this.lots.get(categoryId) ?? [];
    this.lots.set(categoryId, lots);
    if (lot.amount > 0) lots.push(lot);
    else take(lots, -lot.amount, true, ({ month }) => month <= lot.month);
  }

  spend(categoryId: string, date: IsoDate, amount: Minor, onHand: Minor): Spent {
    const month = monthOf(date);
    const lots = (this.lots.get(categoryId) ?? []).filter((lot) => lot.amount > 0).sort((a, b) => a.date.localeCompare(b.date));
    this.lots.set(categoryId, lots);
    const ready = (lot: Lot) => lot.month <= month;
    take(lots, total(lots.filter(ready)) - onHand, false, ready);
    const used = take(lots, amount, false, ready);
    return { amount: total(used), pennyDays: used.reduce((sum, lot) => sum + lot.amount * daysBetween(lot.date, date), 0) };
  }
}
