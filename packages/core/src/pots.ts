import { computeBudget, linesOf, type BudgetInput } from './budget/index.ts';
import { groupBy } from './collections.ts';
import { sum, type Minor } from './money.ts';
import { addDays, monthOf, type IsoDate, type Month } from './month.ts';
import type { Category, CategoryGroup } from './types.ts';

/** A savings pot in the bank account, such as a Monzo pot. */
export interface Pot {
  id: string;
  name: string;
  balance: Minor;
}

export interface PotSettings {
  /** The app's id for the account whose pots are used. */
  accountId: string | null;
  /** The pot that holds money assigned in future months. */
  laterPotId: string | null;
  /** Off: the app only shows the transfers it would make. On: it makes them. */
  enabled: boolean;
  /** How many days before a new month its money moves out of the later pot. */
  rolloverDays: number;
  /** Run auto budget whenever a sync brings in income, or leaves a category overfunded. */
  autoBudgetOnIncome: boolean;
  /**
   * What always stays in the account outside the pots, for card payments and
   * direct debits. Money only goes into pots while the account keeps this much.
   */
  keepInAccount: Minor;
  /** Pots left out of the sidebar. */
  hiddenPotIds: string[];
  /**
   * What must stay in a pot, by pot id, for pots the bank won't let you empty.
   * Syncs never take a pot below it.
   */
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
  /** What the pot should hold. */
  target: Minor;
  /** What fills it: category names, and "Later months" for the later pot. */
  sources: string[];
  /** What must stay in it. */
  minimum: Minor;
  /** Money that should come out of it but stays, to keep its minimum. */
  keptByMinimum: Minor;
}

export interface PotTransfer {
  potId: string;
  name: string;
  /** Positive moves money into the pot, negative takes it out. */
  amount: Minor;
}

export interface PotPlan {
  /** The budget month whose money the category pots hold. */
  month: Month;
  pots: PotTarget[];
  /** Withdrawals first, so deposits have the money they need. */
  transfers: PotTransfer[];
  /** Pots that categories point at but the bank no longer has. */
  missing: string[];
  /** Money the pots should get but that stays in the account, to keep `keepInAccount` there. */
  heldBack: Minor;
}

export interface PotPlanInput {
  budget: BudgetInput;
  pots: readonly Pot[];
  settings: Pick<PotSettings, 'laterPotId' | 'rolloverDays' | 'keepInAccount'> & Partial<Pick<PotSettings, 'potMinimums'>>;
  /** What is in the account outside its pots; null if the bank didn't say, and then nothing goes into pots. */
  mainBalance: Minor | null;
  today: IsoDate;
  /** Which moves to make, when only some pots are being brought into line; all of them if left out. */
  include?: (move: PotTransfer) => boolean;
}

export const LATER_SOURCE = 'Later months';

/** A category's own pot, or else its group's. */
export function potOf(category: Pick<Category, 'potId' | 'groupId'>, groups: readonly CategoryGroup[]): string | null {
  return category.potId ?? groups.find((group) => group.id === category.groupId)?.potId ?? null;
}

/** The month whose money belongs in the category pots: it changes `rolloverDays` before the month starts. */
export function potMonth(today: IsoDate, rolloverDays: number): Month {
  return monthOf(addDays(today, rolloverDays));
}

/** Something that puts money in a pot: a category, or the months to come. */
interface PotSource {
  potId: string;
  amount: Minor;
  name: string;
}

/** What the pots' categories have available, overspent ones counting as nothing. */
function categorySources(budget: BudgetInput, month: Month): PotSource[] {
  const lines = new Map(linesOf(computeBudget(budget, month)).map((line) => [line.id, line]));
  return budget.categories.flatMap((category) => {
    const potId = potOf(category, budget.groups);
    const line = lines.get(category.id);
    return potId && line ? [{ potId, amount: Math.max(line.available, 0), name: category.name }] : [];
  });
}

/** Everything assigned to months after this one, for the later pot if there is one. */
function laterSources(budget: BudgetInput, month: Month, laterPotId: string | null): PotSource[] {
  if (!laterPotId) return [];
  const later = sum(budget.assignments.filter((assignment) => assignment.month > month).map((assignment) => assignment.amount));
  return [{ potId: laterPotId, amount: Math.max(later, 0), name: LATER_SOURCE }];
}

function potTarget(pot: Pot, sources: readonly PotSource[], minimum: Minor): PotTarget {
  const target = sum(sources.map((source) => source.amount));
  // A pot already at or below its minimum gives nothing up; above it, only down to it.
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

/** Moves the account can make: withdrawals first, which add to what it has, then deposits, which take only what's spare. */
function affordableMoves(wanted: readonly PotTransfer[], spareNow: Minor): Pick<PotPlan, 'transfers' | 'heldBack'> {
  let spare = spareNow;
  let heldBack: Minor = 0;
  const transfers = [...wanted]
    .sort((a, b) => a.amount - b.amount)
    .map((move) => {
      const amount = Math.min(move.amount, Math.max(spare, 0));
      heldBack += move.amount - amount;
      spare -= amount;
      return { ...move, amount };
    })
    .filter((move) => move.amount !== 0);
  return { transfers, heldBack };
}

/**
 * Works out what each pot should hold so the bank matches the budget, and the
 * transfers that get it there:
 *
 * - A pot linked to categories (directly, or through their group) holds what
 *   those categories have available this month. Overspent categories count as zero.
 * - The later pot holds everything assigned to months after this one.
 * - Pots nothing points at are left alone.
 * - Money only goes into pots while the account keeps `keepInAccount` outside
 *   them, so card payments and direct debits still have something to come from.
 * - Money only comes out of a pot down to its minimum; the rest stays in it.
 */
export function planPots({ budget, pots, settings, mainBalance, today, include = () => true }: PotPlanInput): PotPlan {
  const month = potMonth(today, settings.rolloverDays);
  const sources = [...categorySources(budget, month), ...laterSources(budget, month, settings.laterPotId)];
  const sourcesByPot = groupBy(sources, (source) => source.potId);
  const targets = [...sourcesByPot].flatMap(([potId, potSources]) => {
    const pot = pots.find((each) => each.id === potId);
    return pot ? [potTarget(pot, potSources, settings.potMinimums?.[potId] ?? 0)] : [];
  });
  const wantedMoves = targets
    .map((pot) => ({ potId: pot.potId, name: pot.name, amount: pot.target - pot.balance + pot.keptByMinimum }))
    .filter((move) => move.amount !== 0 && include(move));
  return {
    month,
    pots: targets,
    ...affordableMoves(wantedMoves, (mainBalance ?? 0) - settings.keepInAccount),
    missing: [...sourcesByPot.keys()].filter((potId) => !pots.some((pot) => pot.id === potId)),
  };
}
