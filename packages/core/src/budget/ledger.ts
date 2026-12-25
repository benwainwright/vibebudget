import type { Minor } from '../money.ts';
import { monthOf, monthRange, type Month } from '../month.ts';
import { addToTotal } from '../collections.ts';
import { INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID } from '../types.ts';
import type { BudgetInput } from './types.ts';

type Entry = BudgetInput['transactions'][number];

/** What went in and out of the budget each month, and what was assigned. */
export class Ledger {
  readonly categoryIds: ReadonlySet<string>;
  private readonly activity = new Map<Month, Map<string, Minor>>();
  private readonly assigned = new Map<Month, Map<string, Minor>>();
  private readonly income = new Map<Month, Minor>();
  private readonly uncategorised = new Map<Month, number>();
  private readonly unassignedMoney = new Map<Month, Minor>();
  private readonly months: Set<Month>;

  constructor(input: BudgetInput, month: Month) {
    this.categoryIds = new Set(input.categories.map((category) => category.id));
    this.months = new Set([month]);
    for (const transaction of input.transactions) this.enter(transaction);
    for (const assignment of input.assignments) {
      if (!this.categoryIds.has(assignment.categoryId)) continue;
      this.months.add(assignment.month);
      addTo(this.assigned, assignment.month, assignment.categoryId, assignment.amount);
    }
  }

  /** Every month from the first with anything in it to the last. */
  timeline(): Month[] {
    const sorted = [...this.months].sort();
    return monthRange(sorted[0] as Month, sorted.at(-1) as Month);
  }

  assignedIn(month: Month, categoryId: string): Minor {
    return this.assigned.get(month)?.get(categoryId) ?? 0;
  }

  activityIn(month: Month, categoryId: string): Minor {
    return this.activity.get(month)?.get(categoryId) ?? 0;
  }

  incomeIn(month: Month): Minor {
    return this.income.get(month) ?? 0;
  }

  /** What a month adds to Ready to Assign: its income, and money in or out with no category. */
  readyMoneyIn(month: Month): Minor {
    return this.incomeIn(month) + (this.unassignedMoney.get(month) ?? 0);
  }

  uncategorisedIn(month: Month): number {
    return this.uncategorised.get(month) ?? 0;
  }

  private enter({ date, amount, categoryId, count = 1 }: Entry): void {
    const month = monthOf(date);
    this.months.add(month);
    if (categoryId === INCOME_CATEGORY_ID) addToTotal(this.income, month, amount);
    else if (categoryId === null || categoryId === TRANSFER_CATEGORY_ID) {
      if (categoryId === null) addToTotal(this.uncategorised, month, count);
      // Money in or out without a category yet changes what there is to assign straight away. So
      // do transfers: between two budget accounts the two sides cancel out, but money moved to or
      // from an account outside the budget leaves or joins it.
      addToTotal(this.unassignedMoney, month, amount);
    } else if (this.categoryIds.has(categoryId)) addTo(this.activity, month, categoryId, amount);
  }
}

function addTo(ledger: Map<Month, Map<string, Minor>>, month: Month, categoryId: string, amount: Minor): void {
  const row = ledger.get(month) ?? new Map<string, Minor>();
  addToTotal(row, categoryId, amount);
  ledger.set(month, row);
}
