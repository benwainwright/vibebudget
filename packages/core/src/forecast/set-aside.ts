import { requirePresent } from '#src/lookup.ts';
import { computeBudget, listLinesOf } from '#src/budget/compute-budget.ts';
import type { BudgetInput } from '#src/budget/types.ts';
import { sum, type Minor } from '#src/money.ts';
import { addDays, addMonths, getMonthOf, type IsoDate, type Month } from '#src/month.ts';
import { isShortTarget, shareDate, listTargetDates } from '#src/targets.ts';
import type { BudgetCategoryLine } from '#src/types.ts';
import type { ForecastDay, ForecastInput } from './types.ts';

const listLongLines = (budget: BudgetInput, month: Month): BudgetCategoryLine[] =>
  listLinesOf(computeBudget({ input: budget, month })).filter(
    (line) => line.targetRule !== null && !isShortTarget(line.targetRule) && line.available > 0,
  );

export const computeLongHeld = (budget: BudgetInput, month: Month): Minor =>
  listLongLines(budget, month).reduce((total, line) => total + line.available, 0);

interface StartingPutAwayInput {
  budget: BudgetInput;
  today: IsoDate;
  stillDue: (categoryId: string) => Minor;
}

export function buildStartingPutAway({ budget, today, stillDue }: StartingPutAwayInput): Map<string, Minor> {
  const month = getMonthOf(today);
  return new Map(
    listLongLines(budget, month).map((line) => {
      const day = shareDate(requirePresent(line.targetRule), month);
      const assigned = Math.max(line.assigned, 0);
      const toCome = day !== null && day >= today ? assigned : Math.min(assigned, stillDue(line.id));
      return [line.id, Math.max(line.available - toCome, 0)];
    }),
  );
}

export function sumSpentAhead(budget: BudgetInput, today: IsoDate): Map<string, Minor> {
  const month = getMonthOf(today);
  const found = new Map<string, Minor>();
  const lines = listLinesOf(computeBudget({ input: budget, month }));
  for (const line of lines) {
    if (line.targetRule === null || !isShortTarget(line.targetRule)) {
      continue;
    }
    const gone = listTargetDates({ rule: line.targetRule, start: `${month}-01`, to: addDays(today, -1) }).length;
    found.set(line.id, Math.max(-line.activity - line.targetRule.amount * gone, 0));
  }
  return found;
}

interface PastDaysInput {
  forecastInput: ForecastInput;
  saved: Minor;
  savedLastMonth: Minor;
}

export function listPastDays({ forecastInput: { today, opening, recent }, saved, savedLastMonth }: PastDaysInput): ForecastDay[] {
  if (!recent) {
    return [];
  }
  const thisMonth = getMonthOf(today);
  const days: ForecastDay[] = [];
  for (let date = `${addMonths(thisMonth, -1)}-01`; date < today; date = addDays(date, 1)) {
    const dayShown = date;
    const since = sum(recent.filter((change) => change.date > dayShown).map((change) => change.amount));
    const savedByThen = getMonthOf(date) === thisMonth ? saved : savedLastMonth;
    days.push({ date, balance: opening - since - savedByThen, setAside: savedByThen });
  }
  return days;
}
