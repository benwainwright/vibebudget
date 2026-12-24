import { addDays, addMonths, formatMonth, isShortTarget, targetDates, type IsoDate, type Month, type TargetRule } from '@budget/core';
import { describeTarget, ordinal } from './components/TargetEditor.tsx';
import { formatDate, money } from './format.ts';
import type { AutoBudgetRunRecord } from './queries.ts';

type Outcome = NonNullable<AutoBudgetRunRecord['outcome']>;
type Step = Outcome['steps'][number];

/** "Mon 21 Dec, 11:49", in this device's time. */
export const formatRunTime = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(
    new Date(iso),
  );

/** "15 Dec 2026" without the year, for dates close by. */
const day = (date: string) => formatDate(date).replace(/ \d{4}$/, '');

const VIA = {
  webhook: 'as it arrived',
  sync: 'when you synced',
  'quick sync': 'at a quick sync',
  'daily sync': 'at the daily sync',
} as const;

/** What set a run off, such as "ACME Payroll paid in £2,500.00 as it arrived". */
export function triggerText(trigger: AutoBudgetRunRecord['trigger']): string {
  if (trigger.kind === 'manual') return 'You pressed Auto budget';
  if (trigger.kind === 'overfunded') {
    const { categories } = trigger;
    const [only] = categories;
    const total = money(categories.reduce((sum, category) => sum + category.amount, 0));
    const over =
      categories.length === 1 && only
        ? `${only.name} became overfunded by ${total}`
        : `${categories.length} categories became overfunded, by ${total} in all,`;
    return `${over} ${trigger.via === 'webhook' ? 'as a payment arrived' : VIA[trigger.via]}`;
  }
  const [first] = trigger.income;
  const what =
    trigger.income.length === 1 && first
      ? `${first.payee} paid in ${money(first.amount)}`
      : `${trigger.income.length} payments came in, ${money(trigger.income.reduce((total, income) => total + income.amount, 0))} in all`;
  return `${what} ${VIA[trigger.via]}`;
}

/** One line saying how a run went. */
export function headline(run: AutoBudgetRunRecord): string {
  if (run.status === 'running') return 'Auto budget is running';
  if (run.status === 'failed' || !run.outcome) return 'Auto budget didn’t finish';
  const { assigned } = run.outcome;
  const freed = takenBack(run.outcome);
  if (assigned > 0) return `Auto budget assigned ${money(assigned)}`;
  return freed > 0 ? `Auto budget put ${money(freed)} back in Ready to Assign` : 'Auto budget had nothing to assign';
}

/** What a run took back from overfunded categories. */
const takenBack = (outcome: Outcome) =>
  outcome.steps.reduce((total, step) => total - (step.reason.kind === 'overfunded' ? step.amount : 0), 0);

/** What a finished run did overall. */
export function summary(outcome: Outcome): string {
  const freed = takenBack(outcome);
  const { available, assigned, left } = outcome;
  const first = freed > 0 ? `It put ${money(freed)} back in Ready to Assign from overfunded categories. ` : '';
  if (available <= 0)
    return freed > 0 ? `${first}That still left no money to share out.` : 'There was no money in Ready to Assign, so it changed nothing.';
  if (assigned === 0)
    return `${first}There was ${money(available)} to share out, but every overspent category, payment and target already had what it needed, so it ${freed > 0 ? 'assigned' : 'changed'} nothing.`;
  return `${first}There was ${money(available)} to share out. It assigned ${money(assigned)}, leaving ${money(left)} in Ready to Assign.`;
}

type Kind = Step['reason']['kind'];

/** One kind of step auto budget took, for one month, with the categories it gave money to or took it from. */
export interface Section {
  key: string;
  kind: Kind;
  title: string;
  /** Why it takes this step, said once for every category under it. */
  why: string;
  rows: {
    step: Step;
    /** What the category was short of: the overspending, the payment or the target. */
    short: number;
    /** What it was for, such as "Council Tax, £145.00 due 23 Dec". */
    detail: string;
  }[];
}

const WHY: Record<Kind | 'savings', string> = {
  overfunded:
    'Categories with more than their target asks for give back what they haven’t spent, keeping enough for scheduled payments still to come. Without a target, they give back what those payments don’t need, which is everything if they have none.',
  overspend:
    'Categories overspent this month are covered before anything else, so the overspending doesn’t come out of next month’s money.',
  payment: 'Each scheduled payment due before the next pay day gets what its category is short of to pay it, in date order.',
  target: 'Then each category with a target due in the month is topped up, in date order.',
  savings: 'Then targets due in a later month get the month’s share of what they still need.',
};

/** Whether a target can fall due more than once in a month, as a weekly one does. */
const comesRoundInMonth = (rule: TargetRule) => isShortTarget(rule) && rule.unit !== 'month';

const datesIn = (rule: TargetRule, month: Month): IsoDate[] => targetDates(rule, `${month}-01`, addDays(`${addMonths(month, 1)}-01`, -1));

/** More dates than this in a month are counted rather than listed. */
const MOST_DATES = 5;

/** A weekly target as what it needs for the whole month, such as "£40.00 by the 1st of each month, due on 5th, 12th, 19th, 26th of December". */
function describeMonth(rule: TargetRule, month: Month): string {
  const dates = datesIn(rule, month);
  const name = formatMonth(month).replace(/ \d{4}$/, '');
  const due =
    dates.length > MOST_DATES
      ? `${dates.length} times in ${name}`
      : `on ${dates.map((date) => ordinal(Number(date.slice(8)))).join(', ')} of ${name}`;
  return `${money(rule.amount * dates.length)} by the 1st of each month, due ${due}`;
}

/**
 * Auto budget funds a weekly target a week at a time. This joins those steps
 * into one for the category's whole month, where it got its first.
 */
function joinWeeks(steps: Step[]): Step[] {
  const joined = new Map<string, Step>();
  steps.forEach((step, index) => {
    const { reason, month, categoryId, amount } = step;
    if (reason.kind !== 'target' || reason.snoozed || !comesRoundInMonth(reason.rule)) {
      joined.set(String(index), step);
      return;
    }
    const key = `${month}|${categoryId}`;
    const first = joined.get(key);
    const goal = reason.rule.amount * datesIn(reason.rule, month as Month).length;
    joined.set(key, first ? { ...first, amount: first.amount + amount } : { ...step, reason: { ...reason, goal } });
  });
  return [...joined.values()];
}

function row(step: Step): Section['rows'][number] {
  const { reason } = step;
  switch (reason.kind) {
    case 'overfunded':
      return {
        step,
        short: step.amount,
        detail: reason.rule
          ? `Had ${money(reason.had)} towards ${describeTarget(reason.rule)}`
          : reason.goal > 0
            ? `Had ${money(reason.had)}, and its scheduled payments need ${money(reason.goal)}`
            : `Had ${money(reason.had)}, with no target or scheduled payments that need it`,
      };
    case 'overspend':
      return {
        step,
        short: reason.overspent,
        detail: reason.ahead
          ? `Had ${money(reason.overspent)} less than nothing in ${formatMonth(step.month as Month)}`
          : `Overspent by ${money(reason.overspent)}`,
      };
    case 'payment':
      return { step, short: reason.cost - reason.had, detail: `${reason.name}, ${money(reason.cost)} due ${day(reason.date)}` };
    case 'target':
      if (reason.snoozed)
        return { step, short: reason.goal - reason.had, detail: `${describeTarget(reason.rule)}, snoozed. Got back what it already had.` };
      if (reason.goal === 0)
        return { step, short: -reason.had, detail: `${describeTarget(reason.rule)}. Got back what had been taken out of it.` };
      return {
        step,
        short: reason.goal - reason.had,
        detail: comesRoundInMonth(reason.rule)
          ? describeMonth(reason.rule, step.month as Month)
          : `${describeTarget(reason.rule)}${reason.date ? `, due ${day(reason.date)}` : ''}`,
      };
  }
}

const ORDER = { payment: 1, target: 2, savings: 3 };

/** A step's kind, telling targets due in a later month (being saved up for), or snoozed, from those due in the step's own. */
const groupOf = ({ month, reason }: Step) =>
  reason.kind === 'target' && (reason.snoozed || datesIn(reason.rule, month as Month).length === 0) ? 'savings' : reason.kind;

/**
 * The steps grouped as auto budget takes them: money taken back from
 * overfunded categories, overspending covered, then for each month its
 * scheduled payments, the targets due in it and those being saved up for.
 * Within each, categories are in the order they got their money, with a
 * weekly target's weeks in one row.
 */
export function sections(steps: Step[]): Section[] {
  // Before any month, which starts with its year.
  const rank = (step: Step) => {
    const group = groupOf(step);
    return group === 'overfunded' ? '0' : group === 'overspend' ? '1' : `${step.month}${ORDER[group]}`;
  };
  const found: Section[] = [];
  // A stable sort keeps the order they were taken in within each section.
  for (const step of joinWeeks(steps).sort((a, b) => rank(a).localeCompare(rank(b)))) {
    const group = groupOf(step);
    const key = rank(step);
    let section = found.at(-1);
    if (section?.key !== key) {
      const month = formatMonth(step.month as Month);
      const title = {
        overfunded: 'Took back from overfunded categories',
        overspend: 'Covered overspending',
        payment: `Scheduled payments in ${month}`,
        target: `Targets for ${month}`,
        savings: `Savings targets in ${month}`,
      }[group];
      section = { key, kind: step.reason.kind, title, why: WHY[group], rows: [] };
      found.push(section);
    }
    section.rows.push(row(step));
  }
  return found;
}

/** The pay periods a run planned, such as "15 Dec to 27 Dec, then 28 Dec to 27 Jan". */
export const periodsText = (periods: Outcome['periods']) =>
  periods.map((period) => `${day(period.start)} to ${day(period.end)}`).join(', then ');
