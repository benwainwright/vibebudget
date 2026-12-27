import type { ForecastMonth } from '@budget/core';
import { shortMonth, cell, formatDate } from '#src/lib/format.ts';
import { Amount } from '#src/components/Amount.tsx';
import { NotFundedCell } from './NotFundedCell.tsx';
import { Muted } from '#src/components/Muted.tsx';

interface MonthRowProperties {
  readonly month: ForecastMonth;
}

export function MonthRow({ month }: MonthRowProperties) {
  return (
    <tr data-testid={`month-${month.month}`}>
      <td className="sticky-left">{shortMonth(month.month)}</td>
      <td className="num">
        <Amount value={month.opening} />
      </td>
      <td className="num">{cell(month.income)}</td>
      <td className="num">{cell(-month.bills)}</td>
      <td className="num">
        <NotFundedCell month={month} />
      </td>
      <td className="num">
        <Amount value={month.closing} strong />
      </td>
      <td className="num">{cell(month.setAside)}</td>
      <td className="num">
        <Amount value={month.lowest.balance} /> <Muted small>{formatDate(month.lowest.date)}</Muted>
      </td>
      <td className="num">{month.growth === null || month.growth === 0 ? '–' : <Amount value={month.growth} />}</td>
    </tr>
  );
}
