import { money } from '#src/lib/format.ts';
import { type BudgetMonth, currentMonth, type Minor, type Month, formatMonth, addMonths } from '@budget/core';
import styles from './BudgetWarnings.module.css';
import { Uncategorised } from './Uncategorised.tsx';
import { Warning } from './Warning.tsx';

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
    <div className={styles['warnings']} data-testid="budget-warnings">
      {budget.uncategorised > 0 && <Uncategorised month={month} count={budget.uncategorised} />}
      {overspent > 0 && month >= currentMonth() && (
        <Warning
          text={`Overspent by ${money(overspent)} this month`}
          explanation={`Cover it from another category, or it comes out of Ready to Assign in ${formatMonth(addMonths(month, 1))}.`}
        />
      )}
      {budget.overspentLastMonth > 0 && (
        <Warning
          text={`Overspent by ${money(budget.overspentLastMonth)} last month`}
          explanation="It has been taken out of this month’s Ready to Assign."
        />
      )}
    </div>
  );
}
