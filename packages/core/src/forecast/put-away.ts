import { sum, type Minor } from '../money.ts';
import type { Month } from '../month.ts';
import { addToTotal } from '../collections.ts';
import type { BudgetCategoryLine } from '../types.ts';

/** What's been put away in each category for its longer target, and so has left the money on hand. */
export class PutAway {
  private readonly held: Map<string, Minor>;

  constructor(
    starting: ReadonlyMap<string, Minor>,
    private readonly stillDueFrom: (categoryId: string, month: Month) => Minor,
  ) {
    this.held = new Map(starting);
  }

  total(): Minor {
    return sum([...this.held.values()]);
  }

  in(categoryId: string): Minor {
    return this.held.get(categoryId) ?? 0;
  }

  add(categoryId: string, amount: Minor): void {
    addToTotal(this.held, categoryId, amount);
  }

  take(categoryId: string, amount: Minor): void {
    this.add(categoryId, -amount);
  }

  /** What a category has that hasn't been put away, less what its payments need; negative when some has been taken back. */
  stillToPutAway(line: BudgetCategoryLine, month: Month): Minor {
    const more = Math.max(line.available, 0) - this.in(line.id);
    return more > 0 ? Math.max(more - this.stillDueFrom(line.id, month), 0) : more;
  }

  /** How much of a payment comes from what's been put away, as this month's money goes first. */
  neededFor(amount: Minor, categoryId: string, available: Minor): Minor {
    const held = this.in(categoryId);
    return held === 0 ? 0 : Math.min(held, Math.max(amount - (available - held), 0));
  }
}
