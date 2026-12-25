import { Alert } from 'antd';
import { money } from '../../../lib/format.ts';
import { type BudgetMonth, currentMonth, type Minor, type Month, formatMonth, addMonths } from '@budget/core';
import { Uncategorised } from './Uncategorised.tsx';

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
      {budget.uncategorised > 0 && <Uncategorised month={month} count={budget.uncategorised} />}
    </>
  );
}
