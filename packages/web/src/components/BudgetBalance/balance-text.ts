import { type Forecast, type FundingGap, BALANCE_MONTHS } from '@budget/core';
import { whole, formatDate, money } from '../../lib/format.ts';

export type Funding = Forecast['funding'];

export const balanceTitle = ({ balances }: Funding, subject = 'The budget') =>
  balances ? `${subject} balances` : `${subject} doesn’t balance`;

export function byName(gaps: readonly FundingGap[]): FundingGap[][] {
  const found = new Map<string, FundingGap[]>();
  for (const gap of gaps) found.set(`${gap.kind} ${gap.name}`, [...(found.get(`${gap.kind} ${gap.name}`) ?? []), gap]);
  return [...found.values()];
}

export function balanceReason({ to, gaps, trend }: Funding): string {
  const falling = `the lowest you’d have on hand each month is falling by about ${whole(-trend.perMonth)} a month`;
  if (gaps.length === 0) {
    const funded = `Every target and payment in the next ${String(BALANCE_MONTHS)} months is funded, up to ${formatDate(to)}`;
    if (trend.perMonth < 0) return `${funded}, but ${falling}.`;
    return `${funded}, and the lowest you’d have on hand each month is ${trend.perMonth === 0 ? 'holding steady' : `growing by about ${whole(trend.perMonth)} a month`}.`;
  }
  const count = byName(gaps).length;
  const short = `${count === 1 ? '1 target or payment isn’t' : `${String(count)} targets and payments aren’t`} fully funded in the next ${String(BALANCE_MONTHS)} months`;
  return trend.perMonth < 0 ? `${short}, and ${falling}.` : `${short}.`;
}

export const firstShort = ({ name, short, date }: FundingGap) => `The first is ${name}, ${money(short)} short on ${formatDate(date)}.`;

export const LISTED = 6;
