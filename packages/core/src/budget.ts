import { sum, type Minor } from './money.ts';
import { addMonths, monthOf, monthRange, type Month } from './month.ts';
import { isShortTarget, leftoverCounts, ruleOf, targetMonth, type TargetRule } from './targets.ts';
import {
  INCOME_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  type Assignment,
  type BudgetCategoryLine,
  type BudgetGroupLine,
  type BudgetMonth,
  type Category,
  type CategoryGroup,
  type CategoryTarget,
  type TargetSnooze,
  type Transaction,
} from './types.ts';

export interface BudgetInput {
  groups: readonly CategoryGroup[];
  categories: readonly Category[];
  assignments: readonly Assignment[];
  /** Monthly targets, each lasting until a later one for the same category. */
  targets: readonly CategoryTarget[];
  /** The months targets are snoozed in. */
  snoozes?: readonly TargetSnooze[];
  /**
   * Transactions from on-budget accounts only. A row may stand for several
   * transactions in the same month and category, summed, with `count` saying how many.
   */
  transactions: readonly (Pick<Transaction, 'date' | 'amount' | 'categoryId'> & { count?: number })[];
}

type Ledger = Map<Month, Map<string, Minor>>;

/** The target in force for a category in a month: the latest one set in or before it. */
export function targetIn(targets: readonly CategoryTarget[], categoryId: string, month: Month): CategoryTarget | null {
  let found: CategoryTarget | null = null;
  for (const target of targets) {
    if (target.categoryId === categoryId && target.month <= month && (found === null || target.month > found.month)) found = target;
  }
  return found;
}

/** What a category's target in a month asks for, or null when it has none or it was ended. */
const ruleFrom = (target: CategoryTarget | null): TargetRule | null =>
  target?.amount != null ? ruleOf({ ...target, amount: target.amount }) : null;

/** Whether a category's target is snoozed in a month. */
export const isSnoozed = (snoozes: readonly TargetSnooze[] | undefined, categoryId: string, month: Month): boolean =>
  snoozes?.some((snooze) => snooze.categoryId === categoryId && snooze.month === month) ?? false;

function addTo(ledger: Ledger, month: Month, key: string, amount: Minor): void {
  const row = ledger.get(month) ?? new Map<string, Minor>();
  row.set(key, (row.get(key) ?? 0) + amount);
  ledger.set(month, row);
}

function lookup(ledger: Ledger, month: Month, key: string): Minor {
  return ledger.get(month)?.get(key) ?? 0;
}

/**
 * What a target will likely ask of a month still to come: its share once each
 * month from `current` up to then has been given what its own target asks for,
 * or what's already assigned if that's more. As in auto budget, a target's
 * money is taken to be spent when it falls due, so the next run starts afresh.
 */
function likelyNeed(
  { targets, snoozes }: BudgetInput,
  categoryId: string,
  month: Month,
  current: Month,
  ledger: { opening: Minor; assignedIn: (month: Month) => Minor; activityIn: (month: Month) => Minor },
): Minor {
  const given = new Map<Month, Minor>();
  let leftover = ledger.opening;
  const ask = (each: Month) => {
    const set = targetIn(targets, categoryId, each);
    const rule = ruleFrom(set);
    if (rule === null) return { need: 0, funded: 0, due: 0 };
    const { need, funded, dates } = targetMonth(rule, (set as CategoryTarget).month, each, {
      assignedIn: (earlier) => given.get(earlier) ?? ledger.assignedIn(earlier),
      leftover,
      snoozedIn: (other) => isSnoozed(snoozes, categoryId, other),
    });
    return { need, funded, due: rule.amount * dates.length };
  };
  for (const each of monthRange(current, addMonths(month, -1))) {
    const { need, funded, due } = ask(each);
    const assigned = ledger.assignedIn(each) + Math.max(need - funded, 0);
    given.set(each, assigned);
    // Spending so far may be some of what's due, so it isn't taken off twice.
    leftover = Math.max(leftover + assigned - Math.max(due, -ledger.activityIn(each)), 0);
  }
  return ask(month).need;
}

/**
 * Envelope ("give every pound a job") budget maths, following the same rules
 * as YNAB:
 *
 * - Income goes into Ready to Assign. You assign it to categories each month.
 * - A category's available balance is what rolled over from last month plus
 *   what you assigned this month plus this month's activity (spending).
 * - A positive available balance rolls over to the next month.
 * - A negative available balance (overspending) does not roll over: the
 *   category resets to zero and the overspend is taken out of the next
 *   month's Ready to Assign.
 * - Ready to Assign for a month is the income received up to the end of that
 *   month, minus everything assigned up to then, minus earlier overspending.
 *   Transactions without a category count against it until they get one, so
 *   it never shows money that has already gone.
 *   It also never shows more than you could assign without making a later
 *   month negative, so money assigned in a future month is accounted for.
 *   Overspending in this month or later isn't: it only comes out of the month
 *   after it, and can still be covered until then.
 *
 * `current` is the month today is in, for a later `month`: what's left over
 * by then may not count towards its targets (see `leftoverCounts`).
 */
export function computeBudget(input: BudgetInput, month: Month, current: Month = month): BudgetMonth {
  const categoryIds = new Set(input.categories.map((category) => category.id));

  const activity: Ledger = new Map();
  const assigned: Ledger = new Map();
  const income = new Map<Month, Minor>();
  const uncategorised = new Map<Month, number>();
  const unassignedMoney = new Map<Month, Minor>();
  const months = new Set<Month>([month]);

  for (const transaction of input.transactions) {
    const transactionMonth = monthOf(transaction.date);
    months.add(transactionMonth);
    if (transaction.categoryId === INCOME_CATEGORY_ID) {
      income.set(transactionMonth, (income.get(transactionMonth) ?? 0) + transaction.amount);
    } else if (transaction.categoryId === null || transaction.categoryId === TRANSFER_CATEGORY_ID) {
      if (transaction.categoryId === null) {
        uncategorised.set(transactionMonth, (uncategorised.get(transactionMonth) ?? 0) + (transaction.count ?? 1));
      }
      // Money in or out without a category yet changes what there is to assign straight away. So
      // do transfers: between two budget accounts the two sides cancel out, but money moved to or
      // from an account outside the budget leaves or joins it.
      unassignedMoney.set(transactionMonth, (unassignedMoney.get(transactionMonth) ?? 0) + transaction.amount);
    } else if (categoryIds.has(transaction.categoryId)) {
      addTo(activity, transactionMonth, transaction.categoryId, transaction.amount);
    }
  }

  for (const assignment of input.assignments) {
    if (categoryIds.has(assignment.categoryId)) {
      months.add(assignment.month);
      addTo(assigned, assignment.month, assignment.categoryId, assignment.amount);
    }
  }

  const sorted = [...months].sort();
  const timeline = monthRange(sorted[0] as Month, sorted[sorted.length - 1] as Month);

  let incomeToDate = 0;
  let assignedToDate = 0;
  let overspendBefore = 0;
  let previousOverspend = 0;
  let carry = new Map<string, Minor>();
  let snapshot = new Map<string, Minor>();
  let overspentLastMonth = 0;
  // Ready to Assign each month before any overspending comes out of it, and the overspending that does.
  const unspent = new Map<Month, Minor>();
  const overspentBefore = new Map<Month, Minor>();
  // What each category had going into the month today is in.
  let opening = new Map<string, Minor>();

  for (const each of timeline) {
    if (each === current) opening = carry;
    overspendBefore += previousOverspend;
    incomeToDate += (income.get(each) ?? 0) + (unassignedMoney.get(each) ?? 0);

    const available = new Map<string, Minor>();
    let overspend = 0;
    for (const id of categoryIds) {
      const assignedHere = lookup(assigned, each, id);
      assignedToDate += assignedHere;
      const balance = Math.max(carry.get(id) ?? 0, 0) + assignedHere + lookup(activity, each, id);
      available.set(id, balance);
      overspend += Math.min(balance, 0);
    }

    unspent.set(each, incomeToDate - assignedToDate);
    overspentBefore.set(each, overspendBefore);
    if (each === month) {
      snapshot = available;
      overspentLastMonth = 0 - previousOverspend;
    }
    previousOverspend = overspend;
    carry = available;
  }

  const fromHere = timeline.filter((candidate) => candidate >= month).map((candidate) => unspent.get(candidate) as Minor);

  const line = (category: Category): BudgetCategoryLine => {
    const set = targetIn(input.targets, category.id, month);
    const rule = ruleFrom(set);
    const setHere = set?.month === month;
    const available = snapshot.get(category.id) as Minor;
    const assignedHere = lookup(assigned, month, category.id);
    const activityHere = lookup(activity, month, category.id);
    const leftover = available - assignedHere - activityHere;
    const counts = leftoverCounts(rule, month, current, lookup(activity, current, category.id) < 0);
    const need = rule
      ? targetMonth(rule, (set as CategoryTarget).month, month, {
          assignedIn: (earlier) => lookup(assigned, earlier, category.id),
          leftover: counts ? leftover : 0,
          snoozedIn: (other) => isSnoozed(input.snoozes, category.id, other),
        })
      : null;
    return {
      id: category.id,
      name: category.name,
      hidden: category.hidden,
      target: need?.need ?? null,
      targetFunded: need?.funded ?? 0,
      targetLikely:
        rule !== null && month > current && !isShortTarget(rule)
          ? likelyNeed(input, category.id, month, current, {
              opening: Math.max(opening.get(category.id) ?? 0, 0),
              assignedIn: (other) => lookup(assigned, other, category.id),
              activityIn: (other) => lookup(activity, other, category.id),
            })
          : null,
      targetProgress: need?.progress ?? null,
      targetRule: rule,
      targetSetHere: setHere,
      targetBefore: setHere ? ruleFrom(targetIn(input.targets, category.id, addMonths(month, -1))) : null,
      targetSnoozed: rule !== null && isSnoozed(input.snoozes, category.id, month),
      assigned: assignedHere,
      activity: activityHere,
      available,
      leftoverNotCounted: counts ? 0 : leftover,
      scheduled: [],
      billsShort: 0,
    };
  };

  const groups: BudgetGroupLine[] = [...input.groups]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    .map((group) => {
      const categories = input.categories
        .filter((category) => category.groupId === group.id)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
        .map(line);
      return {
        id: group.id,
        name: group.name,
        assigned: sum(categories.map((category) => category.assigned)),
        activity: sum(categories.map((category) => category.activity)),
        available: sum(categories.map((category) => category.available)),
        categories,
      };
    });

  return {
    month,
    readyToAssign: Math.min(...fromHere) + (overspentBefore.get(month) as Minor),
    income: income.get(month) ?? 0,
    assigned: sum(groups.map((group) => group.assigned)),
    activity: sum(groups.map((group) => group.activity)),
    available: sum(groups.map((group) => group.available)),
    overspentLastMonth,
    uncategorised: uncategorised.get(month) ?? 0,
    groups,
  };
}
