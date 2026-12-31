import { requirePresent } from '#src/lookup.ts';
import type { Minor } from '#src/money.ts';
import { addMonths, listMonths, type Month } from '#src/month.ts';
import { buildTargetMonth } from '#src/targets.ts';
import { readAskedLessIn, toRule, findTargetIn } from './target-in.ts';
import type { BudgetInput } from './types.ts';

export interface CategoryHistory {
  opening: Minor;
  computeAssignedIn: (month: Month) => Minor;
  activityIn: (month: Month) => Minor;
}

interface AskOfInput {
  budgetInput: BudgetInput;
  categoryId: string;
  month: Month;
  computeAssignedIn: (month: Month) => Minor;
  leftover: Minor;
}

function askOf({ budgetInput, categoryId, month, computeAssignedIn, leftover }: AskOfInput): {
  need: Minor;
  funded: Minor;
  due: Minor;
} {
  const set = findTargetIn({ targets: budgetInput.targets, categoryId, month });
  const rule = toRule(set);
  if (rule === null) {
    return { need: 0, funded: 0, due: 0 };
  }
  const { need, funded, dates } = buildTargetMonth({
    rule,
    setIn: requirePresent(set).month,
    month,
    funding: {
      computeAssignedIn,
      leftover,
      ...readAskedLessIn(budgetInput, categoryId),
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

export function computeLikelyNeed({ input, categoryId, month, current, history }: LikelyNeedInput): Minor {
  const given = new Map<Month, Minor>();
  const computeAssignedIn = (earlier: Month) => given.get(earlier) ?? history.computeAssignedIn(earlier);
  let leftover = history.opening;
  const monthsBefore = listMonths(current, addMonths(month, -1));
  for (const each of monthsBefore) {
    const { need, funded, due } = askOf({ budgetInput: input, categoryId, month: each, computeAssignedIn, leftover });
    const assigned = history.computeAssignedIn(each) + Math.max(need - funded, 0);
    given.set(each, assigned);

    leftover = Math.max(leftover + assigned - Math.max(due, -history.activityIn(each)), 0);
  }
  return askOf({ budgetInput: input, categoryId, month, computeAssignedIn, leftover }).need;
}
