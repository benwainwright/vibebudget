import { type Funding, byName, balanceTitle, balanceReason, LISTED } from './balance-text.ts';
import { useState } from 'react';
import { Alert, Flex, Button } from 'antd';
import type { FundingGap } from '@budget/core';
import { money, formatDate } from '../../lib/format.ts';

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
