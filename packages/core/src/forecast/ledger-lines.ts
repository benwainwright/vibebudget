import { required } from '#src/lookup.ts';
import type { Minor } from '#src/money.ts';
import type { Spent } from '#src/money-age.ts';
import type { IsoDate } from '#src/month.ts';
import type { BudgetCategoryLine } from '#src/types.ts';
import type { ForecastDay, ForecastEvent } from './types.ts';

type Line = Omit<ForecastEvent, 'balance' | 'setAside' | 'age'>;

export const blankLine = {
  recurringId: null,
  late: false,
  target: null,
  funded: null,
  alreadySpent: 0,
  catchUp: 0,
  madeUp: null,
  fromSetAside: 0,
  short: 0,
};

export const savingLine = (date: IsoDate, line: BudgetCategoryLine) => ({
  ...blankLine,
  date,
  name: line.name,
  kind: 'saving' as const,
  categoryId: line.id,
});

function averageAge(spent: readonly Spent[]): number | null {
  const amount = spent.reduce((total, part) => total + part.amount, 0);
  return amount === 0
    ? null
    : Math.round(spent.reduce((total, part) => total + part.pennyDays, 0) / amount);
}

export class ForecastLedger {
  public readonly events: ForecastEvent[] = [];
  public readonly days: ForecastDay[] = [];

  public constructor(
    private onHand: Minor,
    private readonly setAside: () => Minor,
  ) {}

  public enter(line: Line, spent: readonly Spent[]): void {
    this.onHand += line.amount;

    const short = Math.max(line.short, Math.min(-line.amount, -this.onHand));
    this.events.push({
      ...line,
      short,
      balance: this.onHand,
      setAside: this.setAside(),
      age: averageAge(spent),
    });
  }

  public makeUpShare({
    categoryId,
    amount,
    date,
  }: {
    categoryId: string;
    amount: Minor;
    date: IsoDate;
  }): void {
    const isShortShare = (event: ForecastEvent) =>
      event.kind === 'saving' && event.categoryId === categoryId && event.short > 0;
    const share = required(this.events.findLast((event) => isShortShare(event)));
    share.short -= amount;
    share.madeUp = { amount: (share.madeUp?.amount ?? 0) + amount, by: date };
  }

  public closeDay(date: IsoDate): void {
    this.days.push({ date, balance: this.onHand, setAside: this.setAside() });
  }
}
