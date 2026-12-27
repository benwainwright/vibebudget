import type { ScenarioOverlay } from '#src/schemas/scenarios.ts';
import type { BudgetInput } from '#src/budget/types.ts';
import type { RecurringTransaction } from '#src/matching.ts';
import { inTextOrder } from '#src/collections.ts';
import type { BudgetCategoryLine } from '#src/types.ts';
import type { Minor } from '#src/money.ts';
import type { Month } from '#src/month.ts';

export interface Scenario {
  id: string;
  name: string;
  overlay: ScenarioOverlay;
}

export type ScenarioTarget = ScenarioOverlay['targets'][number];

export type ScenarioPayment = ScenarioOverlay['payments'][number];

export interface ScenarioBase {
  budget: BudgetInput;
  recurring: readonly RecurringTransaction[];
}

export const EMPTY_OVERLAY: ScenarioOverlay = {
  targets: [],
  snoozes: [],
  payments: [],
  stopped: [],
};

export const PREFIX = 'scenario:';

export const scenarioId = (payment: Pick<ScenarioPayment, 'id'>) => `${PREFIX}${payment.id}`;

export const inMonthOrder = (targets: readonly ScenarioTarget[]) =>
  targets.toSorted((first, second) => inTextOrder(first.month, second.month));

export interface ScenarioCell {
  line: BudgetCategoryLine;
  target: Minor | null;
  payments: Minor;
  need: Minor;
}

export interface ScenarioMonth {
  month: Month;
  income: Minor;
  cells: Map<string, ScenarioCell>;
  other: Minor;
  needed: Minor;
}
