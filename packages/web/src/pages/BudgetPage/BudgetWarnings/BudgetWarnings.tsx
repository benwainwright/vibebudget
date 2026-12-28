import { money } from '#src/lib/format.ts';
import { type BudgetMonth, currentMonth, type Minor, type Month, formatMonth, addMonths } from '@budget/core';
import styles from './BudgetWarnings.module.css';
import { Uncategorised } from './Uncategorised.tsx';
import { Warning } from './Warning.tsx';

const ABOUT_CASH =
  'This is what your cash accounts hold. It can’t pay for anything by card, so it’s kept out of Ready to Assign. What you pay in cash comes out of this, not out of what’s available in its category.';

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
  const { cashSetAside = 0 } = budget;
  return (
    <div className={styles['warnings']} data-testid="budget-warnings">
      {budget.uncategorised > 0 && <Uncategorised month={month} count={budget.uncategorised} />}
      {overspent > 0 && month >= currentMonth() && (
        <Warning
          text={`${money(overspent)} overspent`}
          explanation={`Cover it from another category, or it comes out of Ready to Assign in ${formatMonth(addMonths(month, 1))}.`}
        />
      )}
      {budget.overspentLastMonth > 0 && (
        <Warning
          text={`${money(budget.overspentLastMonth)} overspent last month`}
          explanation="It has been taken out of this month’s Ready to Assign."
        />
      )}
      {cashSetAside > 0 && <Warning color="blue" text={`${money(cashSetAside)} set aside as cash`} explanation={ABOUT_CASH} />}
    </div>
  );
}
