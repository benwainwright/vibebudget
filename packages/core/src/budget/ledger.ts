import { requirePresent } from '#src/lookup.ts';
import { sum, type Minor } from '#src/money.ts';
import { getMonthOf, listMonths, type Month } from '#src/month.ts';
import { addToTotal, compareText } from '#src/collections.ts';
import { INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID } from '#src/types.ts';
import type { BudgetInput } from './types.ts';

type Entry = BudgetInput['transactions'][number];

export class Ledger {
  public readonly categoryIds: ReadonlySet<string>;
  private readonly activity = new Map<Month, Map<string, Minor>>();
  private readonly assigned = new Map<Month, Map<string, Minor>>();
  private readonly income = new Map<Month, Minor>();
  private readonly uncategorised = new Map<Month, number>();
  private readonly unassignedMoney = new Map<Month, Minor>();
  private readonly cash = new Map<Month, Minor>();
  private readonly cashIncome = new Map<Month, Minor>();
  private readonly cashActivity = new Map<Month, Map<string, Minor>>();
  private readonly months: Set<Month>;

  public constructor(input: BudgetInput, month: Month) {
    this.categoryIds = new Set(input.categories.map((category) => category.id));
    this.months = new Set([month]);
    for (const transaction of input.transactions) {
      this.enter(transaction);
    }
    const { cash = [] } = input;
    for (const entry of cash) {
      this.enterCash(entry);
    }
    for (const assignment of input.assignments) {
      if (!this.categoryIds.has(assignment.categoryId)) {
        continue;
      }
      this.months.add(assignment.month);
      addTo({ ledger: this.assigned, month: assignment.month, categoryId: assignment.categoryId, amount: assignment.amount });
    }
  }

  public listTimeline(): Month[] {
    const sorted = [...this.months].toSorted(compareText);
    return listMonths(requirePresent(sorted[0]), requirePresent(sorted.at(-1)));
  }

  public computeAssignedIn(month: Month, categoryId: string): Minor {
    return this.assigned.get(month)?.get(categoryId) ?? 0;
  }

  public computeActivityIn(month: Month, categoryId: string): Minor {
    return this.activity.get(month)?.get(categoryId) ?? 0;
  }

  public computeCashActivityIn(month: Month, categoryId: string): Minor {
    return this.cashActivity.get(month)?.get(categoryId) ?? 0;
  }

  public computeCashIncomeIn(month: Month): Minor {
    return this.cashIncome.get(month) ?? 0;
  }

  public computeCashSetAsideBy(month: Month): Minor {
    return sum([...this.cash].filter(([each]) => each <= month).map(([, amount]) => amount));
  }

  public computeIncomeIn(month: Month): Minor {
    return this.income.get(month) ?? 0;
  }

  public computeReadyMoneyIn(month: Month): Minor {
    return this.computeIncomeIn(month) + (this.unassignedMoney.get(month) ?? 0);
  }

  public computeUncategorisedIn(month: Month): number {
    return this.uncategorised.get(month) ?? 0;
  }

  private enter({ date, amount, categoryId, count = 1 }: Entry): void {
    const month = getMonthOf(date);
    this.months.add(month);
    if (categoryId === INCOME_CATEGORY_ID) {
      addToTotal({ totals: this.income, key: month, amount });
    } else if (categoryId === null || categoryId === TRANSFER_CATEGORY_ID) {
      if (categoryId === null) {
        addToTotal({ totals: this.uncategorised, key: month, amount: count });
      }

      addToTotal({ totals: this.unassignedMoney, key: month, amount });
    } else if (this.categoryIds.has(categoryId)) {
      addTo({ ledger: this.activity, month, categoryId, amount });
    }
  }

  private enterCash({ date, amount, categoryId, count = 1 }: Entry): void {
    const month = getMonthOf(date);
    this.months.add(month);
    addToTotal({ totals: this.cash, key: month, amount });
    if (categoryId === null) {
      addToTotal({ totals: this.uncategorised, key: month, amount: count });
    } else if (categoryId === INCOME_CATEGORY_ID) {
      addToTotal({ totals: this.cashIncome, key: month, amount });
    } else {
      addTo({ ledger: this.cashActivity, month, categoryId, amount });
    }
  }
}

interface AddToInput {
  ledger: Map<Month, Map<string, Minor>>;
  month: Month;
  categoryId: string;
  amount: Minor;
}

function addTo({ ledger, month, categoryId, amount }: AddToInput): void {
  const row = ledger.get(month) ?? new Map<string, Minor>();
  addToTotal({ totals: row, key: categoryId, amount });
  ledger.set(month, row);
}
