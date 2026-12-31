import { type Forecast, type FundingGap, BALANCE_MONTHS, groupBy } from '@budget/core';
import { formatWhole, formatDate, formatMoneyAmount } from '#src/lib/format.ts';

export type Funding = Forecast['funding'];

export const describeBalanceTitle = ({ balances }: Funding, subject = 'The budget') =>
  balances ? `${subject} balances` : `${subject} doesn’t balance`;

export const groupByName = (gaps: readonly FundingGap[]): FundingGap[][] =>
  Array.from(
    groupBy(gaps, (gap) => `${gap.kind} ${gap.name}`),
    ([, named]) => named,
  );

function describeTrendText({ perMonth }: Funding['trend']): string {
  if (perMonth === 0) {
    return 'the lowest you’d have on hand each month is holding steady';
  }
  const direction = perMonth > 0 ? 'growing' : 'falling';
  return `the lowest you’d have on hand each month is ${direction} by about ${formatWhole(Math.abs(perMonth))} a month`;
}

export function getBalanceReason({ to, gaps, trend }: Funding): string {
  const count = groupByName(gaps).length;
  const isFalling = trend.perMonth < 0;
  if (count === 0) {
    const funded = `Every target and payment in the next ${String(BALANCE_MONTHS)} months is funded, up to ${formatDate(to)}`;
    return `${funded}, ${isFalling ? 'but' : 'and'} ${describeTrendText(trend)}.`;
  }
  const what = count === 1 ? '1 target or payment isn’t' : `${String(count)} targets and payments aren’t`;
  const short = `${what} fully funded in the next ${String(BALANCE_MONTHS)} months`;
  return isFalling ? `${short}, and ${describeTrendText(trend)}.` : `${short}.`;
}

export const getFirstShort = ({ name, short, date }: FundingGap) =>
  `The first is ${name}, ${formatMoneyAmount(short)} short on ${formatDate(date)}.`;
