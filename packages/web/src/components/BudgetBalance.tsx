import { BALANCE_MONTHS, type Forecast, type FundingGap } from '@budget/core';
import { Alert, Button, Flex } from 'antd';
import { useState } from 'react';
import { formatDate, money, whole } from '../format.ts';

type Funding = Forecast['funding'];

export const balanceTitle = ({ balances }: Funding, subject = 'The budget') =>
  balances ? `${subject} balances` : `${subject} doesn’t balance`;

function byName(gaps: readonly FundingGap[]): FundingGap[][] {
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

const LISTED = 6;

export function BudgetBalance({ funding, subject }: { funding: Funding; subject?: string | undefined }) {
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
