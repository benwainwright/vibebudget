import { formatMonth, type Month } from '@budget/core';
import { describeTarget } from './components/TargetEditor.tsx';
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

const VIA = { webhook: 'as it arrived', sync: 'when you synced', 'daily sync': 'at the daily sync' } as const;

/** What set a run off, such as "ACME Payroll paid in £2,500.00 as it arrived". */
export function triggerText(trigger: AutoBudgetRunRecord['trigger']): string {
  if (trigger.kind === 'manual') return 'You pressed Auto budget';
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
  return run.outcome.assigned > 0 ? `Auto budget assigned ${money(run.outcome.assigned)}` : 'Auto budget had nothing to assign';
}

/** What a finished run did overall. */
export function summary(outcome: Outcome): string {
  if (outcome.available <= 0) return 'There was no money in Ready to Assign, so it changed nothing.';
  if (outcome.assigned === 0)
    return `There was ${money(outcome.available)} to share out, but every overspent category, payment and target already had what it needed, so it changed nothing.`;
  return `There was ${money(outcome.available)} to share out. It assigned ${money(outcome.assigned)}, leaving ${money(outcome.left)} in Ready to Assign.`;
}

const shortBy = (wanted: number, got: number) => (got < wanted ? ` The money ran out here, leaving it ${money(wanted - got)} short.` : '');

/** Why a category got its money. */
export function reasonText(step: Step): string {
  const { reason } = step;
  switch (reason.kind) {
    case 'overspend':
      return `It was overspent by ${money(reason.overspent)} this month. Overspending is covered first, so it doesn’t come out of next month’s money.${shortBy(reason.overspent, step.amount)}`;
    case 'payment':
      return `${reason.name} (${money(reason.cost)}) is due on ${day(reason.date)}, and ${step.categoryName} had ${money(reason.had)} towards it.${shortBy(reason.cost - reason.had, step.amount)}`;
    case 'target': {
      const due = reason.date ? `, due ${day(reason.date)}` : '';
      return `Its target is ${describeTarget(reason.rule)}. ${formatMonth(step.month as Month)} needed ${money(reason.goal)} for it${due}, and had ${money(reason.had)}.${shortBy(reason.goal - reason.had, step.amount)}`;
    }
  }
}

/** The pay periods a run planned, such as "15 Dec to 27 Dec, then 28 Dec to 27 Jan". */
export const periodsText = (periods: Outcome['periods']) =>
  periods.map((period) => `${day(period.start)} to ${day(period.end)}`).join(', then ');

/** The steps, grouped by the month whose budget they went into, each month's in the order they were taken. */
export function byMonth(steps: Step[]): { month: Month; steps: Step[] }[] {
  const months: { month: Month; steps: Step[] }[] = [];
  // A stable sort keeps them in the order they were taken within each month.
  for (const step of [...steps].sort((a, b) => a.month.localeCompare(b.month))) {
    const last = months.at(-1);
    if (last?.month === step.month) last.steps.push(step);
    else months.push({ month: step.month as Month, steps: [step] });
  }
  return months;
}
