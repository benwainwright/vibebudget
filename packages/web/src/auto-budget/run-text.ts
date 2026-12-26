import { formatMonth } from '@budget/core';
import { formatDate, money } from '#src/lib/format.ts';
import type { AutoBudgetRunRecord } from './useAutoBudgetRuns.ts';
import type { Outcome } from './types.ts';

export const formatRunTime = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(
    new Date(iso),
  );

export const day = (date: string) => formatDate(date).replace(/ \d{4}$/, '');

const VIA = {
  webhook: 'as it arrived',
  sync: 'when you synced',
  'quick sync': 'at a quick sync',
  'daily sync': 'at the daily sync',
} as const;

export function triggerText(trigger: AutoBudgetRunRecord['trigger']): string {
  if (trigger.kind === 'manual') {
    return 'You pressed Auto budget';
  }
  if (trigger.kind === 'month') {
    return `${formatMonth(trigger.month)} started`;
  }
  if (trigger.kind === 'overfunded') {
    const { categories } = trigger;
    const [only] = categories;
    const total = money(categories.reduce((sum, category) => sum + category.amount, 0));
    const over =
      only && categories.length === 1
        ? `${only.name} became overfunded by ${total}`
        : `${String(categories.length)} categories became overfunded, by ${total} in all,`;
    return `${over} ${trigger.via === 'webhook' ? 'as a payment arrived' : VIA[trigger.via]}`;
  }
  const [first] = trigger.income;
  const what =
    first && trigger.income.length === 1
      ? `${first.payee} paid in ${money(first.amount)}`
      : `${String(trigger.income.length)} payments came in, ${money(trigger.income.reduce((total, income) => total + income.amount, 0))} in all`;
  return `${what} ${VIA[trigger.via]}`;
}

export function headline(run: AutoBudgetRunRecord): string {
  if (run.status === 'running') {
    return 'Auto budget is running';
  }
  if (run.status === 'failed' || !run.outcome) {
    return 'Auto budget didn’t finish';
  }
  if (run.outcome.assigned > 0) {
    return `Auto budget assigned ${money(run.outcome.assigned)}`;
  }
  const freed = takenBack(run.outcome);
  return freed > 0 ? `Auto budget put ${money(freed)} back in Ready to Assign` : 'Auto budget had nothing to assign';
}

const takenBack = (outcome: Outcome) =>
  outcome.steps.reduce((total, step) => total - (step.reason.kind === 'overfunded' ? step.amount : 0), 0);

export function summary(outcome: Outcome): string {
  const freed = takenBack(outcome);
  const { available, assigned, left } = outcome;
  const first = freed > 0 ? `It put ${money(freed)} back in Ready to Assign from overfunded categories. ` : '';
  if (available <= 0) {
    return freed > 0 ? `${first}That still left no money to share out.` : 'There was no money in Ready to Assign, so it changed nothing.';
  }
  if (assigned === 0) {
    return `${first}There was ${money(available)} to share out, but every overspent category, payment and target already had what it needed, so it ${freed > 0 ? 'assigned' : 'changed'} nothing.`;
  }
  return `${first}There was ${money(available)} to share out. It assigned ${money(assigned)}, leaving ${money(left)} in Ready to Assign.`;
}

export const periodsText = (periods: Outcome['periods']) =>
  periods.map((period) => `${day(period.start)} to ${day(period.end)}`).join(', then ');
