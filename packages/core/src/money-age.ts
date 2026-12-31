import { requirePresent } from './lookup.ts';
import { compareText } from './collections.ts';
import type { Minor } from './money.ts';
import { computeDaysBetween, getMonthOf, type IsoDate, type Month } from './month.ts';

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

function take({ lots, amount, newest, from }: { lots: Lot[]; amount: Minor; newest: boolean; from: (lot: Lot) => boolean }): Lot[] {
  const taken: Lot[] = [];
  let left = amount;
  const inTurn = newest ? lots.toReversed() : lots;
  for (const lot of inTurn) {
    if (left <= 0) {
      break;
    }
    if (!from(lot)) {
      continue;
    }
    const used = Math.min(lot.amount, left);
    lot.amount -= used;
    left -= used;
    taken.push({ ...lot, amount: used });
  }
  return taken;
}

const sumTotal = (lots: readonly Lot[]): Minor => lots.reduce((sum, lot) => sum + lot.amount, 0);

const buildLotKey = (month: Month, categoryId: string) => `${month} ${categoryId}`;

interface MoneyAgesParts {
  assignments: readonly { month: Month; categoryId: string; amount: Minor }[];
  budgeted: readonly Budgeted[];
  today: IsoDate;
}

export class MoneyAges {
  private readonly lots = new Map<string, Lot[]>();

  public constructor({ assignments, budgeted, today }: MoneyAgesParts) {
    const oldestFirst = assignments.toSorted((first, second) => compareText(first.month, second.month));
    const recorded = new Map<string, Lot[]>();
    for (const { categoryId, ...lot } of budgeted) {
      const known = recorded.get(buildLotKey(lot.month, categoryId)) ?? [];
      recorded.set(buildLotKey(lot.month, categoryId), known);
      if (lot.amount > 0) {
        known.push(lot);
      } else {
        take({ lots: known, amount: -lot.amount, newest: true, from: () => true });
      }
    }
    for (const { month, categoryId, amount } of oldestFirst) {
      const known = take({
        lots: recorded.get(buildLotKey(month, categoryId)) ?? [],
        amount: Math.max(amount, 0),
        newest: true,
        from: () => true,
      }).toReversed();
      const date = requirePresent([`${month}-01`, today, ...known.map((lot) => lot.date)].toSorted(compareText)[0]);
      this.addBudget(categoryId, { month, date, amount: amount - sumTotal(known) });
      for (const lot of known) {
        this.addBudget(categoryId, lot);
      }
    }
  }

  public addBudget(categoryId: string, lot: Lot): void {
    const lots = this.lots.get(categoryId) ?? [];
    this.lots.set(categoryId, lots);
    if (lot.amount > 0) {
      lots.push(lot);
    } else {
      take({ lots, amount: -lot.amount, newest: true, from: ({ month }) => month <= lot.month });
    }
  }

  public spend({ categoryId, date, amount, onHand }: { categoryId: string; date: IsoDate; amount: Minor; onHand: Minor }): Spent {
    const month = getMonthOf(date);
    const lots = (this.lots.get(categoryId) ?? [])
      .filter((lot) => lot.amount > 0)
      .toSorted((first, second) => first.date.localeCompare(second.date));
    this.lots.set(categoryId, lots);
    const isReady = (lot: Lot) => lot.month <= month;

    take({ lots, amount: sumTotal(lots.filter((lot) => isReady(lot))) - onHand, newest: false, from: isReady });
    const used = take({ lots, amount, newest: false, from: isReady });
    return { amount: sumTotal(used), pennyDays: used.reduce((sum, lot) => sum + lot.amount * computeDaysBetween(lot.date, date), 0) };
  }
}
