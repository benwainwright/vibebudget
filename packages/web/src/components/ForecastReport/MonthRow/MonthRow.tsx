import type { ForecastMonth } from '@budget/core';
import { shortMonth, money, dayMonth } from '../../../lib/format.ts';
import { Amount } from '../../Amount/Amount.tsx';
import { NotFundedCell } from '../NotFundedCell/NotFundedCell.tsx';
import { Muted } from '../../Muted/Muted.tsx';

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
      <td className="num">{money(month.income)}</td>
      <td className="num">{money(-month.bills)}</td>
      <td className="num">
        <NotFundedCell month={month} />
      </td>
      <td className="num">
        <Amount value={month.closing} strong />
      </td>
      <td className="num">{month.setAside > 0 ? money(month.setAside) : '–'}</td>
      <td className="num">
        <Amount value={month.lowest.balance} /> <Muted small>{dayMonth(month.lowest.date)}</Muted>
      </td>
      <td className="num">{month.growth === null ? '–' : <Amount value={month.growth} />}</td>
    </tr>
  );
}
