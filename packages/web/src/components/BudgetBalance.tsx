import { BALANCE_MONTHS, type Forecast, type FundingGap } from '@budget/core';
import { Alert, Button, Flex } from 'antd';
import { useState } from 'react';
import { formatDate, money, whole } from '../format.ts';

type Funding = Forecast['funding'];

/** The answer the forecast is for: whether the budget balances. */
export const balanceTitle = ({ balances }: Funding, subject = 'The budget') =>
  balances ? `${subject} balances` : `${subject} doesn’t balance`;

/** Everything that isn't funded, each once with every date it's short on, the first to go short first. */
function byName(gaps: readonly FundingGap[]): FundingGap[][] {
  const found = new Map<string, FundingGap[]>();
  for (const gap of gaps) found.set(`${gap.kind} ${gap.name}`, [...(found.get(`${gap.kind} ${gap.name}`) ?? []), gap]);
  return [...found.values()];
}

/** Why the budget does or doesn't balance, in a sentence. */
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

/** What goes short first, for where there's no room to list it all. */
export const firstShort = ({ name, short, date }: FundingGap) => `The first is ${name}, ${money(short)} short on ${formatDate(date)}.`;

/** How many to list before offering the rest. */
const LISTED = 6;

/** Says whether the budget balances, and lists what isn't funded when it doesn't. */
export function BudgetBalance({ funding, subject }: { funding: Funding; subject?: string }) {
  const [all, setAll] = useState(false);
  const short = byName(funding.gaps);
  return (
    <Alert
      data-testid="budget-balance"
      type={funding.balances ? 'success' : 'error'}
      showIcon
      title={<strong>{balanceTitle(funding, subject)}</strong>}
      description={
        <Flex vertical gap={8} align="start">
          <span>{balanceReason(funding)}</span>
          {short.length > 0 && (
            <ul style={{ margin: 0, paddingInlineStart: 20 }} aria-label="Not fully funded">
              {(all ? short : short.slice(0, LISTED)).map((gaps) => {
                const { kind, name, short: missing, date } = gaps[0] as FundingGap;
                return (
                  <li key={`${kind} ${name}`}>
                    {name}
                    {kind === 'saving' && ' (saving)'}: {money(missing)} short on {formatDate(date)}
                    {gaps.length > 1 && `, and ${String(gaps.length - 1)} more ${gaps.length === 2 ? 'time' : 'times'}`}
                  </li>
                );
              })}
            </ul>
          )}
          {short.length > LISTED && (
            <Button
              size="small"
              onClick={() => {
                setAll(!all);
              }}
            >
              {all ? 'Show fewer' : `Show all ${String(short.length)}`}
            </Button>
          )}
        </Flex>
      }
    />
  );
}
