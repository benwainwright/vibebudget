import { formatMonth, type Month, hasText } from '@budget/core';
import { describeTarget } from '#src/lib/describe-target.ts';
import { formatDate, money } from '#src/lib/format.ts';
import type { Section } from './sections.ts';
import { describeMonth, dueDates, isDueAgainInMonth } from './target-dates.ts';
import type { JoinedStep, Kind, Step } from './types.ts';

type ReasonOf<Named extends Kind> = Extract<Step['reason'], { kind: Named }>;

function overfundedDetail({ rule, had, goal }: ReasonOf<'overfunded'>): string {
  if (rule) {
    return `Had ${money(had)} towards ${describeTarget(rule)}`;
  }
  return goal > 0
    ? `Had ${money(had)}, and its scheduled payments need ${money(goal)}`
    : `Had ${money(had)}, with no target or scheduled payments that need it`;
}

function overspentDetail({ ahead, overspent }: ReasonOf<'overspend'>, month: Month): string {
  return ahead ? `Had ${money(overspent)} less than nothing in ${formatMonth(month)}` : `Overspent by ${money(overspent)}`;
}

function targetDetail(reason: ReasonOf<'target'>, month: Month): string {
  const detail = fullTargetDetail(reason, month);
  return reason.givenUp === undefined ? detail : `${detail}. Asks for ${money(reason.givenUp)} less, as you moved that out.`;
}

function fullTargetDetail({ rule, snoozed, goal, date }: ReasonOf<'target'>, month: Month): string {
  const target = describeTarget(rule);
  if (snoozed) {
    return `${target}, snoozed. Got back what it already had.`;
  }
  if (goal === 0) {
    return `${target}. Got back what had been taken out of it.`;
  }
  if (isDueAgainInMonth(rule)) {
    return describeMonth(rule, month);
  }
  return hasText(date) ? `${target}, due ${formatDate(date)}` : target;
}

function paymentDetail({ name, cost, date }: ReasonOf<'payment'>, { dates, month }: JoinedStep): string {
  const due = dates ? dueDates(dates, month) : `due ${formatDate(date)}`;
  return `${name}, ${money(cost)} ${due}`;
}

export function row(step: JoinedStep): Section['rows'][number] {
  const { reason, amount, month } = step;
  switch (reason.kind) {
    case 'overfunded': {
      return { step, short: amount, detail: overfundedDetail(reason) };
    }
    case 'overspend': {
      return { step, short: reason.overspent, detail: overspentDetail(reason, month) };
    }
    case 'payment': {
      return { step, short: reason.cost - reason.had, detail: paymentDetail(reason, step) };
    }
    case 'target': {
      return { step, short: reason.goal - reason.had, detail: targetDetail(reason, month) };
    }
  }
}
