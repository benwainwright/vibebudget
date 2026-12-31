import { formatMoney } from '@budget/core';
import type { IncomeArrived } from '#src/bank-service/types.ts';
import type { PushMessage } from '#src/warnings/types.ts';
import type { AutoBudgetRun, OverfundedCategory } from './types.ts';

function describeWhatItDid({ assigned, freed }: AutoBudgetRun): string {
  if (assigned > 0) {
    return `Auto budget assigned ${formatMoney({ amount: assigned })}`;
  }
  if (freed > 0) {
    return `Auto budget put ${formatMoney({ amount: freed })} back in Ready to Assign`;
  }
  return 'Auto budget had nothing to assign';
}

function describeWhatCameIn(income: readonly IncomeArrived[]): string[] {
  const [first] = income;
  if (!first) {
    return [];
  }
  return [income.length === 1 ? `${first.payee} came in.` : `${String(income.length)} payments came in.`];
}

function describeWhatWasOverfunded(categories: readonly OverfundedCategory[]): string[] {
  const [first] = categories;
  if (!first) {
    return [];
  }
  const one = `${first.name} became overfunded by ${formatMoney({ amount: first.amount })}.`;
  return [categories.length === 1 ? one : `${String(categories.length)} categories became overfunded.`];
}

interface RunNoticeInput {
  run: AutoBudgetRun;
  income: readonly IncomeArrived[];
  categories: readonly OverfundedCategory[];
}

export function runNotice({ run, income, categories }: RunNoticeInput): PushMessage {
  const why = [...describeWhatCameIn(income), ...describeWhatWasOverfunded(categories)].join(' ') || 'A new month has started.';
  return {
    card: 'autoBudget',
    title: describeWhatItDid(run),
    body: `${why} Tap to see what it did and why.`,
    url: `/history?show=auto&run=${run.id}`,
  };
}
