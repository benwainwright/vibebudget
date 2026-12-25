import type { Kind, Step } from './types.ts';
import { datesIn, joinWeeks } from './target-dates.ts';
import { valueFor, formatMonth } from '@budget/core';
import { row } from './step-row.ts';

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
