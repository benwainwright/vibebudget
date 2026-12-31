import { sum, type Minor } from '#src/money.ts';
import type { Month } from '#src/month.ts';
import { addToTotal } from '#src/collections.ts';
import type { BudgetCategoryLine } from '#src/types.ts';

export class PutAway {
  private readonly held: Map<string, Minor>;

  public constructor(
    starting: ReadonlyMap<string, Minor>,
    private readonly stillDueFrom: (categoryId: string, month: Month) => Minor,
  ) {
    this.held = new Map(starting);
  }

  public sumTotal(): Minor {
    return sum(this.held.values());
  }

  public getAmountIn(categoryId: string): Minor {
    return this.held.get(categoryId) ?? 0;
  }

  public add(categoryId: string, amount: Minor): void {
    addToTotal({ totals: this.held, key: categoryId, amount });
  }

  public take(categoryId: string, amount: Minor): void {
    this.add(categoryId, -amount);
  }

  public computeStillToPutAway(line: BudgetCategoryLine, month: Month): Minor {
    const more = Math.max(line.available, 0) - this.getAmountIn(line.id);
    return more > 0 ? Math.max(more - this.stillDueFrom(line.id, month), 0) : more;
  }

  public computeNeededFor({ amount, categoryId, available }: { amount: Minor; categoryId: string; available: Minor }): Minor {
    const held = this.getAmountIn(categoryId);
    return held === 0 ? 0 : Math.min(held, Math.max(amount - (available - held), 0));
  }
}
