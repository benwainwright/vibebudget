import { required } from '#src/lookup.ts';
import type { RecurringTransaction } from '#src/matching.ts';
import { type Month, lastDayOf, type IsoDate, monthOf } from '#src/month.ts';
import { payments, startOf, shares } from '#src/payments.ts';
import { type Minor, sum } from '#src/money.ts';
import { addToTotal } from '#src/collections.ts';
import type { BudgetCategoryLine } from '#src/types.ts';
import {
  type ScenarioCell,
  type ScenarioBase,
  type ScenarioMonth,
  PREFIX,
  scenarioId,
} from './types.ts';
import { isShortTarget } from '#src/targets.ts';
import type { ScenarioOverlay } from '#src/schemas/scenarios.ts';
import { applyScenario } from './apply.ts';
import { linesOf, computeBudget } from '#src/budget/compute-budget.ts';

export const paymentsIn = (schedule: RecurringTransaction, month: Month) =>
  payments({ schedule, from: `${month}-01`, to: lastDayOf(month) }).filter(
    (payment) => payment.due >= startOf(schedule),
  );

function moneyInAndOut(
  recurring: readonly RecurringTransaction[],
  month: Month,
): { income: Minor; out: Map<string | null, Minor> } {
  const out = new Map<string | null, Minor>();
  let income: Minor = 0;
  for (const schedule of recurring) {
    const parts = paymentsIn(schedule, month).flatMap((payment) => shares(schedule, payment));
    for (const { categoryId, amount } of parts) {
      if (amount !== null && amount > 0) {
        income += amount;
      } else {
        addToTotal({ totals: out, key: categoryId, amount: -(amount ?? 0) });
      }
    }
  }
  return { income, out };
}

function targetAsk({
  targetRule,
  targetSnoozed,
  targetLikely,
  target,
}: BudgetCategoryLine): Minor | null {
  if (targetRule === null) {
    return null;
  }
  return targetSnoozed ? 0 : (targetLikely ?? target);
}

function scenarioCell(line: BudgetCategoryLine, due: Minor): ScenarioCell {
  const target = targetAsk(line);
  const isSaving = line.targetRule !== null && !isShortTarget(line.targetRule);
  return {
    line,
    target,
    payments: due,
    need: isSaving ? required(target) : Math.max(target ?? 0, due),
  };
}

interface ScenarioMonthInput {
  base: ScenarioBase;
  overlay: ScenarioOverlay;
  month: Month;
  today: IsoDate;
}

export function scenarioMonth({ base, overlay, month, today }: ScenarioMonthInput): ScenarioMonth {
  const { budget, recurring } = applyScenario({ input: { ...base, matches: [] }, overlay, today });
  const { income, out } = moneyInAndOut(recurring, month);
  const lines = linesOf(computeBudget({ input: budget, month, current: monthOf(today) }));
  const cells = new Map(
    lines
      .filter((line) => !line.id.startsWith(PREFIX))
      .map((line) => [line.id, scenarioCell(line, out.get(line.id) ?? 0)]),
  );

  for (const payment of overlay.payments) {
    const due = out.get(scenarioId(payment));
    if (due === undefined) {
      continue;
    }

    const cell = required(cells.get(required(payment.categoryId)));
    cells.set(cell.line.id, { ...cell, payments: cell.payments + due, need: cell.need + due });
  }
  const covered = sum(lines.map((line) => out.get(line.id) ?? 0));
  const other = sum(out.values()) - covered;
  return {
    month,
    income,
    cells,
    other,
    needed: other + sum(Array.from(cells.values(), (cell) => cell.need)),
  };
}
