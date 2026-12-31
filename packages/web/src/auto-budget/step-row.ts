import { formatMonth, type Month, hasText } from '@budget/core';
import { describeTarget } from '#src/lib/describe-target.ts';
import { formatDate, formatMoneyAmount } from '#src/lib/format.ts';
import type { Section } from './sections.ts';
import { describeMonth, getDueDates, isDueAgainInMonth } from './target-dates.ts';
import type { JoinedStep, Kind, Step } from './types.ts';

type ReasonOf<Named extends Kind> = Extract<Step['reason'], { kind: Named }>;

function describeOverfundedDetail({ rule, had, goal }: ReasonOf<'overfunded'>): string {
  if (rule) {
    return `Had ${formatMoneyAmount(had)} towards ${describeTarget(rule)}`;
  }
  return goal > 0
    ? `Had ${formatMoneyAmount(had)}, and its scheduled payments need ${formatMoneyAmount(goal)}`
    : `Had ${formatMoneyAmount(had)}, with no target or scheduled payments that need it`;
}

function describeOverspentDetail({ ahead, overspent }: ReasonOf<'overspend'>, month: Month): string {
  return ahead
    ? `Had ${formatMoneyAmount(overspent)} less than nothing in ${formatMonth(month)}`
    : `Overspent by ${formatMoneyAmount(overspent)}`;
}

function describeTargetDetail(reason: ReasonOf<'target'>, month: Month): string {
  const detail = describeFullTargetDetail(reason, month);
  return reason.givenUp === undefined ? detail : `${detail}. Asks for ${formatMoneyAmount(reason.givenUp)} less, as you moved that out.`;
}

function describeFullTargetDetail({ rule, snoozed, goal, date }: ReasonOf<'target'>, month: Month): string {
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

function describePaymentDetail({ name, cost, date }: ReasonOf<'payment'>, { dates, month }: JoinedStep): string {
  const due = dates ? getDueDates(dates, month) : `due ${formatDate(date)}`;
  return `${name}, ${formatMoneyAmount(cost)} ${due}`;
}

export function buildRow(step: JoinedStep): Section['rows'][number] {
  const { reason, amount, month } = step;
  switch (reason.kind) {
    case 'overfunded': {
      return { step, short: amount, detail: describeOverfundedDetail(reason) };
    }
    case 'overspend': {
      return { step, short: reason.overspent, detail: describeOverspentDetail(reason, month) };
    }
    case 'payment': {
      return { step, short: reason.cost - reason.had, detail: describePaymentDetail(reason, step) };
    }
    case 'target': {
      return { step, short: reason.goal - reason.had, detail: describeTargetDetail(reason, month) };
    }
  }
}
