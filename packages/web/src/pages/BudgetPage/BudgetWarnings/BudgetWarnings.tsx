import { Alert } from 'antd';
import { money } from '../../../lib/format.ts';
import { type BudgetMonth, currentMonth, type Minor, type Month, formatMonth, addMonths } from '@budget/core';
import { Link } from 'react-router';
import { searchLink } from '../../../lib/search-link.ts';

interface BudgetWarningsProperties {
  readonly month: Month;
  readonly budget: BudgetMonth;
}

function overspentIn(budget: BudgetMonth): Minor {
  const categories = budget.groups.flatMap((group) => group.categories);
  return categories.reduce((total, { available }) => total + Math.max(-available, 0), 0);
}

export function BudgetWarnings({ month, budget }: BudgetWarningsProperties) {
  const overspent = overspentIn(budget);
  return (
    <>
      {budget.overspentLastMonth > 0 && (
        <Alert
          type="warning"
          title={`You overspent by ${money(budget.overspentLastMonth)} last month. It has been taken out of Ready to Assign.`}
        />
      )}
      {overspent > 0 && month >= currentMonth() && (
        <Alert
          type="warning"
          title={`You’ve overspent by ${money(overspent)} this month. Cover it from another category, or it comes out of Ready to Assign in ${formatMonth(addMonths(month, 1))}.`}
        />
      )}
      {budget.uncategorised > 0 && (
        <Alert
          type="info"
          title={
            <>
              {budget.uncategorised} transaction{budget.uncategorised === 1 ? '' : 's'} this month{' '}
              {budget.uncategorised === 1 ? 'needs' : 'need'} a category.{' '}
              <Link to={searchLink(`category = none and month = ${month}`)}>Categorise them</Link>
            </>
          }
        />
      )}
    </>
  );
}
