import { formatMonth } from '@budget/core';
import { formatDate, formatMoneyAmount } from '#src/lib/format.ts';
import type { AutoBudgetRunRecord } from './useAutoBudgetRuns.ts';
import type { Outcome } from './types.ts';

const VIA = {
  webhook: 'as it arrived',
  sync: 'when you synced',
  'quick sync': 'at a quick sync',
  'daily sync': 'at the daily sync',
} as const;

export function describeTriggerText(trigger: AutoBudgetRunRecord['trigger']): string {
  if (trigger.kind === 'manual') {
    return 'You pressed Auto budget';
  }
  if (trigger.kind === 'month') {
    return `${formatMonth(trigger.month)} started`;
  }
  if (trigger.kind === 'overfunded') {
    const { categories } = trigger;
    const [only] = categories;
    const total = formatMoneyAmount(categories.reduce((sum, category) => sum + category.amount, 0));
    const over =
      only && categories.length === 1
        ? `${only.name} became overfunded by ${total}`
        : `${String(categories.length)} categories became overfunded, by ${total} in all,`;
    return `${over} ${trigger.via === 'webhook' ? 'as a payment arrived' : VIA[trigger.via]}`;
  }
  const [first] = trigger.income;
  const what =
    first && trigger.income.length === 1
      ? `${first.payee} paid in ${formatMoneyAmount(first.amount)}`
      : `${String(trigger.income.length)} payments came in, ${formatMoneyAmount(trigger.income.reduce((total, income) => total + income.amount, 0))} in all`;
  return `${what} ${VIA[trigger.via]}`;
}

export function describeHeadline(run: AutoBudgetRunRecord): string {
  if (run.status === 'running') {
    return 'Auto budget is running';
  }
  if (run.status === 'failed' || !run.outcome) {
    return 'Auto budget didn’t finish';
  }
  if (run.outcome.assigned > 0) {
    return `Auto budget assigned ${formatMoneyAmount(run.outcome.assigned)}`;
  }
  const freed = sumTakenBack(run.outcome);
  return freed > 0 ? `Auto budget put ${formatMoneyAmount(freed)} back in Ready to Assign` : 'Auto budget had nothing to assign';
}

const sumTakenBack = (outcome: Outcome) =>
  outcome.steps.reduce((total, step) => total - (step.reason.kind === 'overfunded' ? step.amount : 0), 0);

export function describeWhyNothing(outcome: Outcome): string {
  const freed = sumTakenBack(outcome);
  const { putBack = 0, available } = outcome;
  const first = freed > 0 ? `It put ${formatMoneyAmount(freed)} back in Ready to Assign from overfunded categories. ` : '';
  if (putBack > 0) {
    const left = available > 0 ? 'Everything else already had what it needed.' : 'That left no money to share out.';
    return `${first}It put back ${formatMoneyAmount(putBack)} that had been taken out of later months. ${left}`;
  }
  if (available <= 0) {
    return freed > 0 ? `${first}That still left no money to share out.` : 'There was no money in Ready to Assign, so it changed nothing.';
  }
  return `${first}There was ${formatMoneyAmount(available)} to share out, but every overspent category, payment and target already had what it needed, so it ${freed > 0 ? 'assigned' : 'changed'} nothing.`;
}

export function listFigures(outcome: Outcome): { label: string; amount: number }[] {
  const freed = sumTakenBack(outcome);
  const { putBack = 0, available, assigned, left } = outcome;
  return [
    ...(freed > 0 ? [{ label: 'Taken back first', amount: freed }] : []),
    ...(putBack > 0 ? [{ label: 'Put back in later months', amount: putBack }] : []),
    { label: 'To share out', amount: available },
    { label: 'Assigned', amount: assigned },
    { label: 'Left in Ready to Assign', amount: left },
  ];
}

export const describePeriodsText = (periods: Outcome['periods']) =>
  periods.map((period) => `${formatDate(period.start)} to ${formatDate(period.end)}`).join(', then ');
