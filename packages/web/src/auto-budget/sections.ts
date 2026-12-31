import type { Kind, Step } from './types.ts';
import { joinPayments } from './join-payments.ts';
import { listDatesIn, joinWeeks } from './target-dates.ts';
import { formatMonth, groupBy, compareText, type Month, getValue, requirePresent } from '@budget/core';
import { buildRow } from './step-row.ts';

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
  payment: 'Each scheduled payment due before your next pay day gets what its category is short of to pay it, in date order.',
  target: 'Then each category with a target due in the month is topped up, in date order.',
  savings: 'Then targets due in a later month get the month’s share of what they still need.',
};

const ORDER = { payment: 1, target: 2, savings: 3 };

const groupOf = ({ month, reason }: Step) =>
  reason.kind === 'target' && (reason.snoozed || listDatesIn(reason.rule, month).length === 0) ? 'savings' : reason.kind;

type Group = ReturnType<typeof groupOf>;

function rankOf(step: Step): string {
  const group = groupOf(step);
  if (group === 'overfunded') {
    return '0';
  }
  return group === 'overspend' ? '1' : `${step.month}${String(getValue(ORDER, group))}`;
}

function getTitleOf(group: Group, month: Month): string {
  const name = formatMonth(month);
  const titles: Record<Group, string> = {
    overfunded: 'Took back from overfunded categories',
    overspend: 'Covered overspending',
    payment: `Scheduled payments in ${name}`,
    target: `Targets for ${name}`,
    savings: `Savings targets in ${name}`,
  };
  return getValue(titles, group);
}

export function listSections(steps: Step[]): Section[] {
  const ranked = joinPayments(joinWeeks(steps)).toSorted((first, second) => compareText(rankOf(first), rankOf(second)));
  return [...groupBy(ranked, rankOf)].map(([key, own]) => {
    const first = requirePresent(own[0]);
    const group = groupOf(first);
    return {
      key,
      kind: first.reason.kind,
      title: getTitleOf(group, first.month),
      why: getValue(WHY, group),
      rows: own.map((step) => buildRow(step)),
    };
  });
}
