import { computeFirstDifference } from '#src/collections.ts';
import { sum, type Minor } from '#src/money.ts';
import type { Month } from '#src/month.ts';
import type { BudgetCategoryLine, BudgetGroupLine, BudgetMonth, CategoryGroup } from '#src/types.ts';
import { computeBalancesIn } from './balances.ts';
import { buildCategoryLine, type MonthView, type WithCash } from './category-line.ts';
import { Ledger } from './ledger.ts';
import type { BudgetInput } from './types.ts';

type Totals = Record<'assigned' | 'activity' | 'cashActivity' | 'available', Minor>;

const sumTotals = (lines: readonly Totals[]): Totals => ({
  assigned: sum(lines.map((line) => line.assigned)),
  activity: sum(lines.map((line) => line.activity)),
  cashActivity: sum(lines.map((line) => line.cashActivity)),
  available: sum(lines.map((line) => line.available)),
});

const compareSavedOrder = (first: { sortOrder: number; name: string }, second: { sortOrder: number; name: string }) =>
  computeFirstDifference(first.sortOrder - second.sortOrder, first.name.localeCompare(second.name));

function groupLine(view: MonthView, { id, name }: CategoryGroup): WithCash<BudgetGroupLine> {
  const categories = view.input.categories
    .filter((category) => category.groupId === id)
    .toSorted(compareSavedOrder)
    .map((category) => buildCategoryLine(view, category));
  return { id, name, ...sumTotals(categories), categories };
}

export const listLinesOf = (budget: Pick<BudgetMonth, 'groups'>): BudgetCategoryLine[] =>
  budget.groups.flatMap((group) => group.categories);

interface ComputeInput {
  input: BudgetInput;
  month: Month;
  current?: Month;
}

export function computeBudget({ input, month, current = month }: ComputeInput): WithCash<BudgetMonth> {
  const ledger = new Ledger(input, month);
  const balances = computeBalancesIn({ ledger, month, current });
  const view: MonthView = { input, month, current, ledger, balances };
  const groups = input.groups.toSorted(compareSavedOrder).map((group) => groupLine(view, group));
  return {
    month,
    readyToAssign: balances.readyToAssign,
    income: ledger.computeIncomeIn(month) + ledger.computeCashIncomeIn(month),
    cashSetAside: ledger.computeCashSetAsideBy(month),
    ...sumTotals(groups),
    overspentLastMonth: balances.overspentLastMonth,
    overspentEarlier: balances.overspentEarlier,
    uncategorised: ledger.computeUncategorisedIn(month),
    groups,
  };
}
