import { DashCell } from './DashCell.tsx';
import { AmountOrDash } from '#src/components/domain/money/AmountOrDash.tsx';
import type { ForecastMonth } from '@budget/core';
import { formatShortMonth, formatDate } from '#src/lib/format.ts';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { NotFundedCell } from './NotFundedCell.tsx';
import { Muted } from '#src/components/core/Muted.tsx';

interface GrowthProperties {
  readonly amount: number | null;
}

interface MonthRowProperties {
  readonly month: ForecastMonth;
}

function Growth({ amount }: GrowthProperties) {
  return amount === null || amount === 0 ? <AmountOrDash amount={0} /> : <Amount value={amount} />;
}

export function MonthRow({ month }: MonthRowProperties) {
  return (
    <tr data-testid={`month-${month.month}`}>
      <th scope="row" className="sticky-left">
        {formatShortMonth(month.month)}
      </th>
      <td className="num">
        <Amount value={month.opening} />
      </td>
      <DashCell amount={month.income} />
      <DashCell amount={-month.bills} />
      <td className="num">
        <NotFundedCell month={month} />
      </td>
      <td className="num">
        <Amount value={month.closing} strong />
      </td>
      <DashCell amount={month.setAside} />
      <td className="num">
        <Amount value={month.lowest.balance} /> <Muted small>{formatDate(month.lowest.date)}</Muted>
      </td>
      <td className="num">
        <Growth amount={month.growth} />
      </td>
    </tr>
  );
}
