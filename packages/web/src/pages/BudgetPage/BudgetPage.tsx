import { Alert, Flex, Spin } from 'antd';
import { BudgetActions } from './BudgetActions/BudgetActions.tsx';
import { BudgetView } from './BudgetView.tsx';
import { BudgetWarnings } from './BudgetWarnings/BudgetWarnings.tsx';
import { MonthHeading } from './MonthHeading/MonthHeading.tsx';
import { useBudgetPage } from './useBudgetPage.ts';

export function BudgetPage() {
  const { month, heading, shownMonth, budget, view } = useBudgetPage();
  return (
    <Flex vertical gap={16}>
      <MonthHeading month={month} budget={heading.data} />
      <BudgetActions month={month} />
      {budget.isPending && <Spin />}
      {budget.error && <Alert type="error" title={budget.error.message} />}
      {budget.data && (
        <>
          <BudgetWarnings month={shownMonth} budget={budget.data} />
          <BudgetView month={shownMonth} view={view} />
        </>
      )}
    </Flex>
  );
}
