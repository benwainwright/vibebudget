import { formatMoneyAmount } from '#src/lib/format.ts';
import { type BudgetMonth, getCurrentMonth, type Minor, type Month, formatMonth, addMonths } from '@budget/core';
import styles from './BudgetWarnings.module.css';
import { AboutCash } from './AboutCash.tsx';
import { Uncategorised } from './Uncategorised.tsx';
import { Warning } from './Warning.tsx';

interface BudgetWarningsProperties {
  readonly month: Month;
  readonly budget: BudgetMonth;
}

function computeOverspentIn(budget: BudgetMonth): Minor {
  const categories = budget.groups.flatMap((group) => group.categories);
  return categories.reduce((total, { available }) => total + Math.max(-available, 0), 0);
}

export function BudgetWarnings({ month, budget }: BudgetWarningsProperties) {
  const overspent = computeOverspentIn(budget);
  const { cashSetAside = 0, overspentEarlier = 0 } = budget;
  return (
    <div className={styles['warnings']} data-testid="budget-warnings">
      {budget.uncategorised > 0 && <Uncategorised month={month} count={budget.uncategorised} />}
      {overspent > 0 && month >= getCurrentMonth() && (
        <Warning
          text={`${formatMoneyAmount(overspent)} overspent`}
          explanation={`Cover it from another category, or it comes out of Ready to Assign in ${formatMonth(addMonths(month, 1))}.`}
        />
      )}
      {budget.overspentLastMonth > 0 && (
        <Warning
          text={`${formatMoneyAmount(budget.overspentLastMonth)} overspent last month`}
          explanation="It has been taken out of this month’s Ready to Assign."
        />
      )}
      {overspentEarlier > 0 && (
        <Warning
          text={`${formatMoneyAmount(overspentEarlier)} overspent in earlier months`}
          explanation="It has been taken out of Ready to Assign in every month since. Cover it in the month it was overspent to get it back."
        />
      )}
      {cashSetAside > 0 && (
        <Warning color="blue" text={`${formatMoneyAmount(cashSetAside)} in cash, not in any category`} explanation={<AboutCash />} />
      )}
    </div>
  );
}
