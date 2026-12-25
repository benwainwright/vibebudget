import type { Minor } from '../money.ts';
import { monthOf, type IsoDate, type Month } from '../month.ts';
import type { Planned } from './planned.ts';

/** What's still to come, taken one at a time in order. */
export class ExpectedQueue {
  private next = 0;

  constructor(private readonly planned: readonly Planned[]) {}

  /** Takes the next one due on a day, or undefined once the day has no more. */
  takeDueOn(date: IsoDate): Planned | undefined {
    const item = this.planned[this.next];
    if (item?.date !== date) return undefined;
    this.next++;
    return item;
  }

  hasMoreMoneyInOn(date: IsoDate): boolean {
    const following = this.planned[this.next];
    return following?.date === date && following.amount > 0;
  }

  /** What a category's scheduled payments still to come in the month need. The next one is in that month, if any is. */
  stillDueFrom(categoryId: string, month: Month): Minor {
    let due: Minor = 0;
    for (let index = this.next; index < this.planned.length; index++) {
      const { date, parts } = this.planned[index] as Planned;
      if (monthOf(date) !== month) break;
      for (const part of parts) if (part.categoryId === categoryId) due += Math.max(-part.amount, 0);
    }
    return due;
  }
}
