import { sum, type Minor } from '../money.ts';
import type { Month } from '../month.ts';
import { addToTotal } from '../collections.ts';
import type { BudgetCategoryLine } from '../types.ts';

export class PutAway {
  private readonly held: Map<string, Minor>;

  constructor(
    starting: ReadonlyMap<string, Minor>,
    private readonly stillDueFrom: (categoryId: string, month: Month) => Minor,
  ) {
    this.held = new Map(starting);
  }

  total(): Minor {
    return sum(this.held.values());
  }

  in(categoryId: string): Minor {
    return this.held.get(categoryId) ?? 0;
  }

  add(categoryId: string, amount: Minor): void {
    addToTotal({ totals: this.held, key: categoryId, amount });
  }

  take(categoryId: string, amount: Minor): void {
    this.add(categoryId, -amount);
  }

  stillToPutAway(line: BudgetCategoryLine, month: Month): Minor {
    const more = Math.max(line.available, 0) - this.in(line.id);
    return more > 0 ? Math.max(more - this.stillDueFrom(line.id, month), 0) : more;
  }

  neededFor({ amount, categoryId, available }: { amount: Minor; categoryId: string; available: Minor }): Minor {
    const held = this.in(categoryId);
    return held === 0 ? 0 : Math.min(held, Math.max(amount - (available - held), 0));
  }
}
