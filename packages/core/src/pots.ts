import { hasText } from '#src/text.ts';
import { computeBudget, linesOf } from './budget/compute-budget.ts';
import type { BudgetInput } from './budget/types.ts';
import { groupBy } from './collections.ts';
import { valueIfKnown } from './lookup.ts';
import { sum, type Minor } from './money.ts';
import { addDays, monthOf, type IsoDate, type Month } from './month.ts';
import type { Category, CategoryGroup } from './types.ts';

export interface Pot {
  id: string;
  name: string;
  balance: Minor;
}

export interface PotSettings {
  accountId: string | null;
  laterPotId: string | null;
  enabled: boolean;
  rolloverDays: number;
  autoBudgetOnIncome: boolean;
  keepInAccount: Minor;
  hiddenPotIds: string[];
  potMinimums: Record<string, Minor>;
}

export const DEFAULT_POT_SETTINGS: PotSettings = {
  accountId: null,
  laterPotId: null,
  enabled: false,
  rolloverDays: 0,
  autoBudgetOnIncome: false,
  keepInAccount: 10_000,
  hiddenPotIds: [],
  potMinimums: {},
};

export interface PotTarget {
  potId: string;
  name: string;
  balance: Minor;
  target: Minor;
  sources: string[];
  minimum: Minor;
  keptByMinimum: Minor;
}

export interface PotTransfer {
  potId: string;
  name: string;
  amount: Minor;
}

export interface PotPlan {
  month: Month;
  pots: PotTarget[];
  transfers: PotTransfer[];
  missing: string[];
  heldBack: Minor;
  overspent: string[];
}

export interface PotPlanInput {
  budget: BudgetInput;
  pots: readonly Pot[];
  settings: Pick<PotSettings, 'laterPotId' | 'rolloverDays' | 'keepInAccount'> &
    Partial<Pick<PotSettings, 'potMinimums'>>;
  mainBalance: Minor | null;
  today: IsoDate;
  include?: ((move: PotTransfer) => boolean) | undefined;
}

export const LATER_SOURCE = 'Later months';

export function potOf(
  category: Pick<Category, 'potId' | 'groupId'>,
  groups: readonly CategoryGroup[],
): string | null {
  return category.potId ?? groups.find((group) => group.id === category.groupId)?.potId ?? null;
}

export function potMonth(today: IsoDate, rolloverDays: number): Month {
  return monthOf(addDays(today, rolloverDays));
}

interface PotSource {
  potId: string;
  amount: Minor;
  name: string;
}

function categorySources(budget: BudgetInput, month: Month): PotSource[] {
  const lines = new Map(
    linesOf(computeBudget({ input: budget, month })).map((line) => [line.id, line]),
  );
  return budget.categories.flatMap((category) => {
    const potId = potOf(category, budget.groups);
    const line = lines.get(category.id);
    return line && hasText(potId)
      ? { potId, amount: Math.max(line.available, 0), name: category.name }
      : [];
  });
}

function overspentCategories(budget: BudgetInput, months: readonly Month[]): string[] {
  const lines = months.flatMap((month) => linesOf(computeBudget({ input: budget, month })));
  const overspent = new Set(lines.filter((line) => line.available < 0).map((line) => line.id));
  return budget.categories
    .filter((category) => overspent.has(category.id))
    .map((category) => category.name);
}

function laterSources({
  budget,
  month,
  laterPotId,
}: {
  budget: BudgetInput;
  month: Month;
  laterPotId: string | null;
}): PotSource[] {
  if (!hasText(laterPotId)) {
    return [];
  }
  const later = sum(
    budget.assignments
      .filter((assignment) => assignment.month > month)
      .map((assignment) => assignment.amount),
  );
  return [{ potId: laterPotId, amount: Math.max(later, 0), name: LATER_SOURCE }];
}

function potTarget({
  pot,
  sources,
  minimum,
}: {
  pot: Pot;
  sources: readonly PotSource[];
  minimum: Minor;
}): PotTarget {
  const target = sum(sources.map((source) => source.amount));

  const lowest = Math.min(pot.balance, Math.max(target, minimum));
  return {
    potId: pot.id,
    name: pot.name,
    balance: pot.balance,
    target,
    sources: sources.map((source) => source.name),
    minimum,
    keptByMinimum: lowest - Math.min(target, pot.balance),
  };
}

function affordableMoves(
  wanted: readonly PotTransfer[],
  spareNow: Minor,
): Pick<PotPlan, 'transfers' | 'heldBack'> {
  let spare = spareNow;
  let heldBack: Minor = 0;
  const transfers = wanted
    .toSorted((first, second) => first.amount - second.amount)
    .map((move) => {
      const amount = Math.min(move.amount, Math.max(spare, 0));
      heldBack += move.amount - amount;
      spare -= amount;
      return { ...move, amount };
    })
    .filter((move) => move.amount !== 0);
  return { transfers, heldBack };
}

export function planPots({
  budget,
  pots,
  settings,
  mainBalance,
  today,
  include = () => true,
}: PotPlanInput): PotPlan {
  const month = potMonth(today, settings.rolloverDays);
  const sources = [
    ...categorySources(budget, month),
    ...laterSources({ budget, month, laterPotId: settings.laterPotId }),
  ];
  const sourcesByPot = groupBy(sources, (source) => source.potId);
  const targets = [...sourcesByPot].flatMap(([potId, potSources]) => {
    const pot = pots.find((each) => each.id === potId);
    return pot
      ? [
          potTarget({
            pot,
            sources: potSources,
            minimum: valueIfKnown(settings.potMinimums ?? {}, potId) ?? 0,
          }),
        ]
      : [];
  });
  const wantedMoves = targets
    .map((pot) => ({
      potId: pot.potId,
      name: pot.name,
      amount: pot.target - pot.balance + pot.keptByMinimum,
    }))
    .filter((move) => move.amount !== 0 && include(move));
  const overspent = overspentCategories(budget, [...new Set([monthOf(today), month])]);
  return {
    month,
    pots: targets,
    overspent,
    ...affordableMoves(
      overspent.length === 0 ? wantedMoves : [],
      (mainBalance ?? 0) - settings.keepInAccount,
    ),
    missing: [...sourcesByPot].flatMap(([potId]) =>
      pots.some((pot) => pot.id === potId) ? [] : potId,
    ),
  };
}
