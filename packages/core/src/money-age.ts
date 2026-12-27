import { required } from './lookup.ts';
import { inTextOrder } from './collections.ts';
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

function take({
  lots,
  amount,
  newest,
  from,
}: {
  lots: Lot[];
  amount: Minor;
  newest: boolean;
  from: (lot: Lot) => boolean;
}): Lot[] {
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

const total = (lots: readonly Lot[]): Minor => lots.reduce((sum, lot) => sum + lot.amount, 0);

const lotKey = (month: Month, categoryId: string) => `${month} ${categoryId}`;

interface MoneyAgesParts {
  assignments: readonly { month: Month; categoryId: string; amount: Minor }[];
  budgeted: readonly Budgeted[];
  today: IsoDate;
}

export class MoneyAges {
  private readonly lots = new Map<string, Lot[]>();

  public constructor({ assignments, budgeted, today }: MoneyAgesParts) {
    const oldestFirst = assignments.toSorted((first, second) =>
      inTextOrder(first.month, second.month),
    );
    const recorded = new Map<string, Lot[]>();
    for (const { categoryId, ...lot } of budgeted) {
      const known = recorded.get(lotKey(lot.month, categoryId)) ?? [];
      recorded.set(lotKey(lot.month, categoryId), known);
      if (lot.amount > 0) {
        known.push(lot);
      } else {
        take({ lots: known, amount: -lot.amount, newest: true, from: () => true });
      }
    }
    for (const { month, categoryId, amount } of oldestFirst) {
      const known = take({
        lots: recorded.get(lotKey(month, categoryId)) ?? [],
        amount: Math.max(amount, 0),
        newest: true,
        from: () => true,
      }).toReversed();
      const date = required(
        [`${month}-01`, today, ...known.map((lot) => lot.date)].toSorted(inTextOrder)[0],
      );
      this.budget(categoryId, { month, date, amount: amount - total(known) });
      for (const lot of known) {
        this.budget(categoryId, lot);
      }
    }
  }

  public budget(categoryId: string, lot: Lot): void {
    const lots = this.lots.get(categoryId) ?? [];
    this.lots.set(categoryId, lots);
    if (lot.amount > 0) {
      lots.push(lot);
    } else {
      take({ lots, amount: -lot.amount, newest: true, from: ({ month }) => month <= lot.month });
    }
  }

  public spend({
    categoryId,
    date,
    amount,
    onHand,
  }: {
    categoryId: string;
    date: IsoDate;
    amount: Minor;
    onHand: Minor;
  }): Spent {
    const month = monthOf(date);
    const lots = (this.lots.get(categoryId) ?? [])
      .filter((lot) => lot.amount > 0)
      .toSorted((first, second) => first.date.localeCompare(second.date));
    this.lots.set(categoryId, lots);
    const isReady = (lot: Lot) => lot.month <= month;

    take({
      lots,
      amount: total(lots.filter((lot) => isReady(lot))) - onHand,
      newest: false,
      from: isReady,
    });
    const used = take({ lots, amount, newest: false, from: isReady });
    return {
      amount: total(used),
      pennyDays: used.reduce((sum, lot) => sum + lot.amount * daysBetween(lot.date, date), 0),
    };
  }
}
