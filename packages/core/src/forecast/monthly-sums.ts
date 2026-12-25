import type { Minor } from '#src/money.ts';
import type { IsoDate, Month } from '#src/month.ts';

export interface MonthlySum<CategoryId extends string | null> {
  month: Month;
  date: IsoDate;
  categoryId: CategoryId;
  amount: Minor;
}

export class MonthlySums<CategoryId extends string | null> {
  public readonly sums: MonthlySum<CategoryId>[] = [];
  private readonly byKey = new Map<string, MonthlySum<CategoryId>>();

  public add({ month, categoryId, amount }: Omit<MonthlySum<CategoryId>, 'date'>): void {
    const key = `${month}|${String(categoryId)}`;
    const known = this.byKey.get(key);
    if (known) {
      known.amount += amount;
      return;
    }
    const sum = { month, date: `${month}-01`, categoryId, amount };
    this.byKey.set(key, sum);
    this.sums.push(sum);
  }
}
