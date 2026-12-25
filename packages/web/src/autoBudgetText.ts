import {
  addDays,
  addMonths,
  formatMonth,
  isShortTarget,
  targetDates,
  type IsoDate,
  type Month,
  type TargetRule,
  valueFor,
} from '@budget/core';
import { describeTarget, ordinal } from './components/TargetEditor.tsx';
import { formatDate, money } from './format.ts';
import type { AutoBudgetRunRecord } from './queries.ts';

type Outcome = NonNullable<AutoBudgetRunRecord['outcome']>;
type Step = Outcome['steps'][number];

export const formatRunTime = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(
    new Date(iso),
  );

const day = (date: string) => formatDate(date).replace(/ \d{4}$/, '');

const VIA = {
  webhook: 'as it arrived',
  sync: 'when you synced',
  'quick sync': 'at a quick sync',
  'daily sync': 'at the daily sync',
} as const;

export function triggerText(trigger: AutoBudgetRunRecord['trigger']): string {
  if (trigger.kind === 'manual') return 'You pressed Auto budget';
  if (trigger.kind === 'overfunded') {
    const { categories } = trigger;
    const [only] = categories;
    const total = money(categories.reduce((sum, category) => sum + category.amount, 0));
    const over =
      categories.length === 1 && only
        ? `${only.name} became overfunded by ${total}`
        : `${String(categories.length)} categories became overfunded, by ${total} in all,`;
    return `${over} ${trigger.via === 'webhook' ? 'as a payment arrived' : VIA[trigger.via]}`;
  }
  const [first] = trigger.income;
  const what =
    trigger.income.length === 1 && first
      ? `${first.payee} paid in ${money(first.amount)}`
      : `${String(trigger.income.length)} payments came in, ${money(trigger.income.reduce((total, income) => total + income.amount, 0))} in all`;
  return `${what} ${VIA[trigger.via]}`;
}

export function headline(run: AutoBudgetRunRecord): string {
  if (run.status === 'running') return 'Auto budget is running';
  if (run.status === 'failed' || !run.outcome) return 'Auto budget didn’t finish';
  const { assigned } = run.outcome;
  const freed = takenBack(run.outcome);
  if (assigned > 0) return `Auto budget assigned ${money(assigned)}`;
  return freed > 0 ? `Auto budget put ${money(freed)} back in Ready to Assign` : 'Auto budget had nothing to assign';
}

const takenBack = (outcome: Outcome) =>
  outcome.steps.reduce((total, step) => total - (step.reason.kind === 'overfunded' ? step.amount : 0), 0);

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

export interface Section {
  key: string;
  kind: Kind;
  title: string;
  why: string;
  rows: {
    step: Step;
    short: number;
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

const isDueAgainInMonth = (rule: TargetRule) => isShortTarget(rule) && rule.unit !== 'month';

const datesIn = (rule: TargetRule, month: Month): IsoDate[] =>
  targetDates({ rule, start: `${month}-01`, to: addDays(`${addMonths(month, 1)}-01`, -1) });

const MOST_DATES = 5;

function describeMonth(rule: TargetRule, month: Month): string {
  const dates = datesIn(rule, month);
  const name = formatMonth(month).replace(/ \d{4}$/, '');
  const due =
    dates.length > MOST_DATES
      ? `${String(dates.length)} times in ${name}`
      : `on ${dates.map((date) => ordinal(Number(date.slice(8)))).join(', ')} of ${name}`;
  return `${money(rule.amount * dates.length)} by the 1st of each month, due ${due}`;
}

function joinWeeks(steps: Step[]): Step[] {
  const joined = new Map<string, Step>();
  for (const [index, step] of steps.entries()) {
    const { reason, month, categoryId, amount } = step;
    if (reason.kind !== 'target' || reason.snoozed || !isDueAgainInMonth(reason.rule)) {
      joined.set(String(index), step);
      continue;
    }
    const key = `${month}|${categoryId}`;
    const first = joined.get(key);
    const goal = reason.rule.amount * datesIn(reason.rule, month).length;
    joined.set(key, first ? { ...first, amount: first.amount + amount } : { ...step, reason: { ...reason, goal } });
  }
  return [...joined.values()];
}

function row(step: Step): Section['rows'][number] {
  const { reason } = step;
  switch (reason.kind) {
    case 'overfunded': {
      return {
        step,
        short: step.amount,
        detail: reason.rule
          ? `Had ${money(reason.had)} towards ${describeTarget(reason.rule)}`
          : reason.goal > 0
            ? `Had ${money(reason.had)}, and its scheduled payments need ${money(reason.goal)}`
            : `Had ${money(reason.had)}, with no target or scheduled payments that need it`,
      };
    }
    case 'overspend': {
      return {
        step,
        short: reason.overspent,
        detail: reason.ahead
          ? `Had ${money(reason.overspent)} less than nothing in ${formatMonth(step.month)}`
          : `Overspent by ${money(reason.overspent)}`,
      };
    }
    case 'payment': {
      return { step, short: reason.cost - reason.had, detail: `${reason.name}, ${money(reason.cost)} due ${day(reason.date)}` };
    }
    case 'target': {
      if (reason.snoozed)
        return { step, short: reason.goal - reason.had, detail: `${describeTarget(reason.rule)}, snoozed. Got back what it already had.` };
      if (reason.goal === 0)
        return { step, short: -reason.had, detail: `${describeTarget(reason.rule)}. Got back what had been taken out of it.` };
      return {
        step,
        short: reason.goal - reason.had,
        detail: isDueAgainInMonth(reason.rule)
          ? describeMonth(reason.rule, step.month)
          : `${describeTarget(reason.rule)}${reason.date ? `, due ${day(reason.date)}` : ''}`,
      };
    }
  }
}

const ORDER = { payment: 1, target: 2, savings: 3 };

const groupOf = ({ month, reason }: Step) =>
  reason.kind === 'target' && (reason.snoozed || datesIn(reason.rule, month).length === 0) ? 'savings' : reason.kind;

export function sections(steps: Step[]): Section[] {
  const rank = (step: Step) => {
    const group = groupOf(step);
    return group === 'overfunded' ? '0' : group === 'overspend' ? '1' : `${step.month}${String(valueFor(ORDER, group))}`;
  };
  const found: Section[] = [];
  for (const step of joinWeeks(steps).toSorted((first, second) => rank(first).localeCompare(rank(second)))) {
    const group = groupOf(step);
    const key = rank(step);
    let section = found.at(-1);
    if (section?.key !== key) {
      const month = formatMonth(step.month);
      const title = valueFor(
        {
          overfunded: 'Took back from overfunded categories',
          overspend: 'Covered overspending',
          payment: `Scheduled payments in ${month}`,
          target: `Targets for ${month}`,
          savings: `Savings targets in ${month}`,
        },
        group,
      );
      section = { key, kind: step.reason.kind, title, why: valueFor(WHY, group), rows: [] };
      found.push(section);
    }
    section.rows.push(row(step));
  }
  return found;
}

export const periodsText = (periods: Outcome['periods']) =>
  periods.map((period) => `${day(period.start)} to ${day(period.end)}`).join(', then ');
