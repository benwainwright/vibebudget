import { firstDifference } from '#src/collections.ts';
import { sum, type Minor } from '#src/money.ts';
import type { Month } from '#src/month.ts';
import type { BudgetCategoryLine, BudgetGroupLine, BudgetMonth, CategoryGroup } from '#src/types.ts';
import { balancesIn } from './balances.ts';
import { categoryLine, type MonthView, type WithCash } from './category-line.ts';
import { Ledger } from './ledger.ts';
import type { BudgetInput } from './types.ts';

type Totals = Record<'assigned' | 'activity' | 'cashActivity' | 'available', Minor>;

const totalsOf = (lines: readonly Totals[]): Totals => ({
  assigned: sum(lines.map((line) => line.assigned)),
  activity: sum(lines.map((line) => line.activity)),
  cashActivity: sum(lines.map((line) => line.cashActivity)),
  available: sum(lines.map((line) => line.available)),
});

const inSavedOrder = (first: { sortOrder: number; name: string }, second: { sortOrder: number; name: string }) =>
  firstDifference(first.sortOrder - second.sortOrder, first.name.localeCompare(second.name));

function groupLine(view: MonthView, { id, name }: CategoryGroup): WithCash<BudgetGroupLine> {
  const categories = view.input.categories
    .filter((category) => category.groupId === id)
    .toSorted(inSavedOrder)
    .map((category) => categoryLine(view, category));
  return { id, name, ...totalsOf(categories), categories };
}

export const linesOf = (budget: Pick<BudgetMonth, 'groups'>): BudgetCategoryLine[] => budget.groups.flatMap((group) => group.categories);

export function computeBudget({ input, month, current = month }: { input: BudgetInput; month: Month; current?: Month }): BudgetMonth {
  const ledger = new Ledger(input, month);
  const balances = balancesIn({ ledger, month, current });
  const view: MonthView = { input, month, current, ledger, balances };
  const groups = input.groups.toSorted(inSavedOrder).map((group) => groupLine(view, group));
  return {
    month,
    readyToAssign: balances.readyToAssign,
    income: ledger.incomeIn(month) + ledger.cashIncomeIn(month),
    cashSetAside: ledger.cashSetAsideBy(month),
    ...totalsOf(groups),
    overspentLastMonth: balances.overspentLastMonth,
    overspentEarlier: balances.overspentEarlier,
    uncategorised: ledger.uncategorisedIn(month),
    groups,
  };
}
