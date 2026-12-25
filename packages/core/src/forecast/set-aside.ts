import { computeBudget, linesOf, type BudgetInput } from '../budget/index.ts';
import type { Minor } from '../money.ts';
import { addDays, addMonths, monthOf, type IsoDate, type Month } from '../month.ts';
import { isShortTarget, shareDate, targetDates, type TargetRule } from '../targets.ts';
import type { BudgetCategoryLine } from '../types.ts';
import type { ForecastDay, ForecastInput } from './types.ts';

/** The categories saving for a longer target in a month that have something in them. */
const longLines = (budget: BudgetInput, month: Month): BudgetCategoryLine[] =>
  linesOf(computeBudget(budget, month)).filter((line) => line.targetRule !== null && !isShortTarget(line.targetRule) && line.available > 0);

/** What categories saving for longer targets hold in a month. */
export const longHeld = (budget: BudgetInput, month: Month): Minor =>
  longLines(budget, month).reduce((total, line) => total + line.available, 0);

/**
 * What's already been put away for longer targets: all their categories have,
 * but for this month's share when its day is still to come, and what this
 * month's payments need of what was assigned this month.
 */
export function startingPutAway(budget: BudgetInput, today: IsoDate, stillDue: (categoryId: string) => Minor): Map<string, Minor> {
  const month = monthOf(today);
  return new Map(
    longLines(budget, month).map((line) => {
      const day = shareDate(line.targetRule as TargetRule, month);
      const assigned = Math.max(line.assigned, 0);
      const toCome = day !== null && day >= today ? assigned : Math.min(assigned, stillDue(line.id));
      return [line.id, Math.max(line.available - toCome, 0)];
    }),
  );
}

/**
 * What each category with a target that comes round at least monthly has
 * already spent of the money for the times it's still to fall due this month:
 * what's been spent past what it asked for on the dates already gone. £150
 * spent of £40 a week, with three weeks gone, is £30 of the fourth's.
 */
export function spentAhead(budget: BudgetInput, today: IsoDate): Map<string, Minor> {
  const month = monthOf(today);
  const found = new Map<string, Minor>();
  for (const line of linesOf(computeBudget(budget, month))) {
    if (line.targetRule === null || !isShortTarget(line.targetRule)) continue;
    const gone = targetDates(line.targetRule, `${month}-01`, addDays(today, -1)).length;
    found.set(line.id, Math.max(-line.activity - line.targetRule.amount * gone, 0));
  }
  return found;
}

/**
 * What was on hand at the end of each day from the start of last month to
 * yesterday: what's in the accounts now, less what came in and went out since.
 * What was set aside is only known a month at a time, so last month's is as it
 * ended, and this month's is as it is now.
 */
export function pastDays({ today, opening, recent }: ForecastInput, saved: Minor, savedLastMonth: Minor): ForecastDay[] {
  if (!recent) return [];
  const thisMonth = monthOf(today);
  const days: ForecastDay[] = [];
  for (let date = `${addMonths(thisMonth, -1)}-01`; date < today; date = addDays(date, 1)) {
    const since = recent.reduce((total, change) => (change.date > date ? total + change.amount : total), 0);
    const setAside = monthOf(date) === thisMonth ? saved : savedLastMonth;
    days.push({ date, balance: opening - since - setAside, setAside });
  }
  return days;
}
