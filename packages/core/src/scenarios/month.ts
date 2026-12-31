import { requirePresent } from '#src/lookup.ts';
import type { RecurringTransaction } from '#src/matching.ts';
import { type Month, getLastDayOf, type IsoDate, getMonthOf } from '#src/month.ts';
import { listPayments, startOf, listShares } from '#src/payments.ts';
import { type Minor, sum } from '#src/money.ts';
import { addToTotal } from '#src/collections.ts';
import type { BudgetCategoryLine } from '#src/types.ts';
import { type ScenarioCell, type ScenarioBase, type ScenarioMonth, PREFIX, buildScenarioId } from './types.ts';
import { isShortTarget } from '#src/targets.ts';
import type { ScenarioOverlay } from '#src/schemas/scenarios.ts';
import { applyScenario } from './apply.ts';
import { listLinesOf, computeBudget } from '#src/budget/compute-budget.ts';

export const listPaymentsIn = (schedule: RecurringTransaction, month: Month) =>
  listPayments({ schedule, from: `${month}-01`, to: getLastDayOf(month) }).filter((payment) => payment.due >= startOf(schedule));

function sumMoneyInAndOut(recurring: readonly RecurringTransaction[], month: Month): { income: Minor; out: Map<string | null, Minor> } {
  const out = new Map<string | null, Minor>();
  let income: Minor = 0;
  for (const schedule of recurring) {
    const parts = listPaymentsIn(schedule, month).flatMap((payment) => listShares(schedule, payment));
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

function findTargetAsk({ targetRule, targetSnoozed, targetLikely, target }: BudgetCategoryLine): Minor | null {
  if (targetRule === null) {
    return null;
  }
  return targetSnoozed ? 0 : (targetLikely ?? target);
}

function buildScenarioCell(line: BudgetCategoryLine, due: Minor): ScenarioCell {
  const target = findTargetAsk(line);
  const isSaving = line.targetRule !== null && !isShortTarget(line.targetRule);
  return { line, target, payments: due, need: isSaving ? requirePresent(target) : Math.max(target ?? 0, due) };
}

interface ScenarioMonthInput {
  base: ScenarioBase;
  overlay: ScenarioOverlay;
  month: Month;
  today: IsoDate;
}

export function buildScenarioMonth({ base, overlay, month, today }: ScenarioMonthInput): ScenarioMonth {
  const { budget, recurring } = applyScenario({ input: { ...base, matches: [] }, overlay, today });
  const { income, out } = sumMoneyInAndOut(recurring, month);
  const lines = listLinesOf(computeBudget({ input: budget, month, current: getMonthOf(today) }));
  const cells = new Map(
    lines.filter((line) => !line.id.startsWith(PREFIX)).map((line) => [line.id, buildScenarioCell(line, out.get(line.id) ?? 0)]),
  );

  for (const payment of overlay.payments) {
    const due = out.get(buildScenarioId(payment));
    if (due === undefined) {
      continue;
    }

    const cell = requirePresent(cells.get(requirePresent(payment.categoryId)));
    cells.set(cell.line.id, { ...cell, payments: cell.payments + due, need: cell.need + due });
  }
  const covered = sum(lines.map((line) => out.get(line.id) ?? 0));
  const other = sum(out.values()) - covered;
  return { month, income, cells, other, needed: other + sum(Array.from(cells.values(), (cell) => cell.need)) };
}
