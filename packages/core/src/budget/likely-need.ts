import type { Minor } from '#src/money.ts';
import { addMonths, monthRange, type Month } from '#src/month.ts';
import { targetMonth } from '#src/targets.ts';
import type { CategoryTarget } from '#src/types.ts';
import { isSnoozed, ruleFrom, targetIn } from './target-in.ts';
import type { BudgetInput } from './types.ts';

export interface CategoryHistory {
  opening: Minor;
  assignedIn: (month: Month) => Minor;
  activityIn: (month: Month) => Minor;
}

interface AskOfInput {
  budgetInput: BudgetInput;
  categoryId: string;
  month: Month;
  assignedIn: (month: Month) => Minor;
  leftover: Minor;
}

function askOf({ budgetInput: { targets, snoozes }, categoryId, month, assignedIn, leftover }: AskOfInput): {
  need: Minor;
  funded: Minor;
  due: Minor;
} {
  const set = targetIn({ targets, categoryId, month });
  const rule = ruleFrom(set);
  if (rule === null) {
    return { need: 0, funded: 0, due: 0 };
  }
  const { need, funded, dates } = targetMonth({
    rule,
    setIn: (set as CategoryTarget).month,
    month,
    funding: {
      assignedIn,
      leftover,
      snoozedIn: (other) => isSnoozed({ snoozes, categoryId, month: other }),
    },
  });
  return { need, funded, due: rule.amount * dates.length };
}

interface LikelyNeedInput {
  input: BudgetInput;
  categoryId: string;
  month: Month;
  current: Month;
  history: CategoryHistory;
}

export function likelyNeed({ input, categoryId, month, current, history }: LikelyNeedInput): Minor {
  const given = new Map<Month, Minor>();
  const assignedIn = (earlier: Month) => given.get(earlier) ?? history.assignedIn(earlier);
  let leftover = history.opening;
  const monthsBefore = monthRange(current, addMonths(month, -1));
  for (const each of monthsBefore) {
    const { need, funded, due } = askOf({ budgetInput: input, categoryId, month: each, assignedIn, leftover });
    const assigned = history.assignedIn(each) + Math.max(need - funded, 0);
    given.set(each, assigned);

    leftover = Math.max(leftover + assigned - Math.max(due, -history.activityIn(each)), 0);
  }
  return askOf({ budgetInput: input, categoryId, month, assignedIn, leftover }).need;
}
