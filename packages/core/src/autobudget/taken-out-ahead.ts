import { computeMonthBalances } from '#src/budget/balances.ts';
import type { BudgetInput } from '#src/budget/types.ts';
import { groupBy } from '#src/collections.ts';
import { sum, type Minor } from '#src/money.ts';
import type { Month } from '#src/month.ts';

interface ShortfallInput {
  budget: BudgetInput;
  month: Month;
  assignments: BudgetInput['assignments'];
}

function computeShortfallIn({ budget, month, assignments }: ShortfallInput): Minor {
  const { available } = computeMonthBalances(budget, month);
  return sum(
    [...groupBy(assignments, ({ categoryId }) => categoryId)].map(([categoryId, own]) => {
      const takenOut = -sum(own.map(({ amount }) => amount));
      const short = -(available.get(categoryId) ?? 0);
      return Math.max(Math.min(takenOut, short), 0);
    }),
  );
}

export function computeTakenOutAhead(budget: BudgetInput, startMonth: Month): Minor {
  const ahead = budget.assignments.filter(({ month }) => month > startMonth);
  const byMonth = groupBy(ahead, ({ month }) => month);
  return sum(
    [...byMonth]
      .filter(([, assignments]) => assignments.some(({ amount }) => amount < 0))
      .map(([month, assignments]) => computeShortfallIn({ budget, month, assignments })),
  );
}
