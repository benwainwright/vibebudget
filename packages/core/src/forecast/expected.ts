import { required } from '#src/lookup.ts';
import type { Minor } from '#src/money.ts';
import { monthOf, type IsoDate, type Month } from '#src/month.ts';
import type { Planned } from './planned.ts';

export class ExpectedQueue {
  private next = 0;

  public constructor(private readonly planned: readonly Planned[]) {}

  public takeDueOn(date: IsoDate): Planned | undefined {
    const item = this.planned[this.next];
    if (item?.date !== date) {
      return undefined;
    }
    this.next++;
    return item;
  }

  public hasMoreMoneyInOn(date: IsoDate): boolean {
    const following = this.planned[this.next];
    return following?.date === date && following.amount > 0;
  }

  public stillDueFrom(categoryId: string, month: Month): Minor {
    let due: Minor = 0;
    for (let index = this.next; index < this.planned.length; index++) {
      const { date, parts } = required(this.planned.at(index));
      if (monthOf(date) !== month) {
        break;
      }
      for (const part of parts) {
        if (part.categoryId === categoryId) {
          due += Math.max(-part.amount, 0);
        }
      }
    }
    return due;
  }
}
