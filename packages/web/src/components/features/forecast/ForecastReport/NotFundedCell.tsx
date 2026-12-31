import { AmountOrDash } from '#src/components/domain/money/AmountOrDash.tsx';
import type { ForecastMonth } from '@budget/core';
import { formatMoneyAmount } from '#src/lib/format.ts';
import { Muted } from '#src/components/core/Muted.tsx';

interface NotFundedCellProperties {
  readonly month: ForecastMonth;
}

export function NotFundedCell({ month }: NotFundedCellProperties) {
  return (
    <>
      <AmountOrDash amount={month.unfunded} />
      {month.alreadySpent > 0 && (
        <>
          {' '}
          <Muted small>{formatMoneyAmount(month.alreadySpent)} already spent</Muted>
        </>
      )}
    </>
  );
}
