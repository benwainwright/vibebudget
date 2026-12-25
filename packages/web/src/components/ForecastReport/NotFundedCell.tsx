import type { ForecastMonth } from '@budget/core';
import { money } from '../../lib/format.ts';
import { Muted } from '../Muted.tsx';

interface NotFundedCellProperties {
  readonly month: ForecastMonth;
}

export function NotFundedCell({ month }: NotFundedCellProperties) {
  return (
    <>
      {month.unfunded > 0 ? money(month.unfunded) : '–'}
      {month.alreadySpent > 0 && (
        <>
          {' '}
          <Muted small>{money(month.alreadySpent)} already spent</Muted>
        </>
      )}
    </>
  );
}
