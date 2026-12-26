import { Alert, Flex, Spin } from 'antd';
import { Outdated } from '#src/components/Outdated/Outdated.tsx';
import { BudgetActions } from './BudgetActions/BudgetActions.tsx';
import { BudgetView } from './BudgetView.tsx';
import { MonthHeading } from './MonthHeading/MonthHeading.tsx';
import { useBudgetPage } from './useBudgetPage.ts';

export function BudgetPage() {
  const { month, shownMonth, budget, view, isRoomy } = useBudgetPage();
  const actions = <BudgetActions month={month} />;
  return (
    <Flex vertical gap={16}>
      <MonthHeading month={month} budget={budget.data} isOutdated={budget.isPlaceholderData}>
        {isRoomy && actions}
      </MonthHeading>
      {!isRoomy && actions}
      {budget.isPending && <Spin />}
      {budget.error && <Alert type="error" title={budget.error.message} />}
      {budget.data && (
        <Outdated isOutdated={budget.isPlaceholderData}>
          <Flex vertical gap={16} inert={budget.isPlaceholderData}>
            <BudgetView month={shownMonth} budget={budget.data} view={view} />
          </Flex>
        </Outdated>
      )}
    </Flex>
  );
}
