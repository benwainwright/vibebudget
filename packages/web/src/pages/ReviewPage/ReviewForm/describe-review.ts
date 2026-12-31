import { formatMonth, requirePresent, sum, type Month, type TargetChangeSummary, type TargetSuggestion } from '@budget/core';
import { formatMoneyAmount } from '#src/lib/format.ts';

interface MonthAmount {
  month: Month;
  amount: number;
}

export const describeWhy = ({ kind }: Pick<TargetSuggestion, 'kind'>): string =>
  kind === 'low'
    ? 'You spent more than this in most of the last three months.'
    : 'You didn’t come close to this in any of the last three months.';

function describeMonths(amounts: readonly MonthAmount[]): string {
  const first = requirePresent(amounts.at(0)).month;
  const last = requirePresent(amounts.at(-1)).month;
  return first === last ? formatMonth(first) : `${formatMonth(first)} to ${formatMonth(last)}`;
}

const describeTotal = (amounts: readonly MonthAmount[]): string => formatMoneyAmount(sum(amounts.map(({ amount }) => amount)));

export function describeEffect({ months }: Pick<TargetChangeSummary, 'months'>): string[] {
  const added = months.map(({ month, added: amount }) => ({ month, amount })).filter(({ amount }) => amount > 0);
  const takenBack = months.map(({ month, takenBack: amount }) => ({ month, amount })).filter(({ amount }) => amount > 0);
  if (added.length === 0 && takenBack.length === 0) {
    return ['What’s already assigned stays as it is.'];
  }
  return [
    added.length > 0 ? `Assigns ${describeTotal(added)} more in ${describeMonths(added)}.` : '',
    takenBack.length > 0 ? `Puts ${describeTotal(takenBack)} back in Ready to Assign from ${describeMonths(takenBack)}.` : '',
  ].filter((line) => line !== '');
}

export function describeShort({ short, fromLater }: Omit<TargetChangeSummary, 'months'>, isTakingFromLater: boolean): string {
  if (short <= 0) {
    return 'Every month you’ve already funded stays funded.';
  }
  const left = isTakingFromLater ? short - sum(fromLater.map(({ amount }) => amount)) : short;
  const missing = `Ready to Assign is ${formatMoneyAmount(short)} short of keeping every funded month funded.`;
  return left > 0 ? `${missing} ${formatMoneyAmount(left)} is left for auto budget.` : missing;
}

export const describeFromLater = ({ fromLater }: Pick<TargetChangeSummary, 'fromLater'>): string =>
  fromLater.length > 0
    ? `Moves ${describeTotal(fromLater)} out of other categories in ${describeMonths(fromLater)}.`
    : 'For when Ready to Assign is short and later months have money to give.';
