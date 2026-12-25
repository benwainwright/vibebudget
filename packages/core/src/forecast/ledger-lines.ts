import type { Minor } from '../money.ts';
import type { Spent } from '../money-age.ts';
import type { IsoDate } from '../month.ts';
import type { BudgetCategoryLine } from '../types.ts';
import type { ForecastDay, ForecastEvent } from './types.ts';

type Line = Omit<ForecastEvent, 'balance' | 'setAside' | 'age'>;

export const blankLine = {
  recurringId: null,
  late: false,
  target: null,
  funded: null,
  alreadySpent: 0,
  catchUp: 0,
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

/** How old the money for a payment was, however many categories it came from. */
function averageAge(spent: readonly Spent[]): number | null {
  const amount = spent.reduce((total, part) => total + part.amount, 0);
  return amount === 0 ? null : Math.round(spent.reduce((total, part) => total + part.pennyDays, 0) / amount);
}

/** The forecast's ledger as it's written up, with what's on hand after each line. */
export class ForecastLedger {
  readonly events: ForecastEvent[] = [];
  readonly days: ForecastDay[] = [];

  constructor(
    private onHand: Minor,
    private readonly setAside: () => Minor,
  ) {}

  enter(line: Line, spent: readonly Spent[]): void {
    this.onHand += line.amount;
    // What isn't on hand isn't there for it, whatever was budgeted.
    const short = Math.max(line.short, Math.min(-line.amount, -this.onHand));
    this.events.push({ ...line, short, balance: this.onHand, setAside: this.setAside(), age: averageAge(spent) });
  }

  /** Makes up some of what a category's last share was short. */
  makeUpShare(categoryId: string, amount: Minor): void {
    const isShortShare = (event: ForecastEvent) => event.kind === 'saving' && event.categoryId === categoryId && event.short > 0;
    const share = this.events.findLast(isShortShare) as ForecastEvent;
    share.short -= amount;
  }

  closeDay(date: IsoDate): void {
    this.days.push({ date, balance: this.onHand, setAside: this.setAside() });
  }
}
