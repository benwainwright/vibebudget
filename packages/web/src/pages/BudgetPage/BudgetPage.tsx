import { Loading } from '#src/components/core/Loading.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Flex } from 'antd';
import { Outdated } from '#src/components/core/Outdated/Outdated.tsx';
import { BudgetActions } from './BudgetActions/BudgetActions.tsx';
import { BudgetView } from './BudgetView.tsx';
import { MonthHeading } from './MonthHeading/MonthHeading.tsx';
import { useBudgetPage } from './useBudgetPage.ts';

export function BudgetPage() {
  const { month, shownMonth, budget, view, isRoomy } = useBudgetPage();
  const actions = <BudgetActions month={month} isDisabled={!budget.data} />;
  return (
    <Flex vertical gap={16}>
      <MonthHeading month={month} budget={budget.data} isOutdated={budget.isPlaceholderData} hasFailed={budget.isLoadingError}>
        {isRoomy && actions}
      </MonthHeading>
      {!isRoomy && actions}
      {budget.isPending && <Loading />}
      {budget.isLoadingError && <LoadFailed what="your budget" />}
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
