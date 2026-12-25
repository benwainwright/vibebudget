import { ShowAllShort } from './ShowAllShort/ShowAllShort.tsx';
import { ShortItem } from './ShortItem/ShortItem.tsx';
import { type Funding, balanceTitle, balanceReason, LISTED } from './balance-text.ts';

import { Alert, Flex } from 'antd';
import type { FundingGap } from '@budget/core';

import { useBudgetBalance } from './useBudgetBalance.ts';

export interface BudgetBalanceProperties {
  readonly funding: Funding;
  readonly subject?: string | undefined;
}

export function BudgetBalance({ funding, subject }: BudgetBalanceProperties) {
  const { all, setAll, short } = useBudgetBalance({ funding });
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
                return <ShortItem key={`${kind} ${name}`} kind={kind} name={name} missing={missing} date={date} gaps={gaps} />;
              })}
            </ul>
          )}
          <ShowAllShort short={short} setAll={setAll} all={all} />
        </Flex>
      }
    />
  );
}
