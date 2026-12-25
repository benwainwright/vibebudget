import { type Forecast, type FundingGap, BALANCE_MONTHS, groupBy } from '@budget/core';
import { whole, formatDate, money } from '../../lib/format.ts';

export type Funding = Forecast['funding'];

export const balanceTitle = ({ balances }: Funding, subject = 'The budget') =>
  balances ? `${subject} balances` : `${subject} doesn’t balance`;

export const byName = (gaps: readonly FundingGap[]): FundingGap[][] =>
  Array.from(
    groupBy(gaps, (gap) => `${gap.kind} ${gap.name}`),
    ([, named]) => named,
  );

function trendText({ perMonth }: Funding['trend']): string {
  if (perMonth === 0) {
    return 'the lowest you’d have on hand each month is holding steady';
  }
  const direction = perMonth > 0 ? 'growing' : 'falling';
  return `the lowest you’d have on hand each month is ${direction} by about ${whole(Math.abs(perMonth))} a month`;
}

export function balanceReason({ to, gaps, trend }: Funding): string {
  const count = byName(gaps).length;
  const isFalling = trend.perMonth < 0;
  if (count === 0) {
    const funded = `Every target and payment in the next ${String(BALANCE_MONTHS)} months is funded, up to ${formatDate(to)}`;
    return `${funded}, ${isFalling ? 'but' : 'and'} ${trendText(trend)}.`;
  }
  const what = count === 1 ? '1 target or payment isn’t' : `${String(count)} targets and payments aren’t`;
  const short = `${what} fully funded in the next ${String(BALANCE_MONTHS)} months`;
  return isFalling ? `${short}, and ${trendText(trend)}.` : `${short}.`;
}

export const firstShort = ({ name, short, date }: FundingGap) => `The first is ${name}, ${money(short)} short on ${formatDate(date)}.`;

export const LISTED = 6;
