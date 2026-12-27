import type { ForecastMonth } from '@budget/core';
import { cell, money } from '#src/lib/format.ts';
import { Muted } from '#src/components/Muted.tsx';

interface NotFundedCellProperties {
  readonly month: ForecastMonth;
}

export function NotFundedCell({ month }: NotFundedCellProperties) {
  return (
    <>
      {cell(month.unfunded)}
      {month.alreadySpent > 0 && (
        <>
          {' '}
          <Muted small>{money(month.alreadySpent)} already spent</Muted>
        </>
      )}
    </>
  );
}
