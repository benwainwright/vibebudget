import type { Month } from '@budget/core';
import { Flex } from 'antd';
import { ConfirmPanel } from '#src/components/core/ConfirmPanel/ConfirmPanel.tsx';
import { FundingButtons } from '#src/pages/BudgetPage/FundingButtons.tsx';
import { useBudgetActions } from './useBudgetActions.ts';

interface BudgetActionsProperties {
  readonly month: Month;
  readonly isDisabled: boolean;
}

export function BudgetActions({ month, isDisabled }: BudgetActionsProperties) {
  const { auto, rebudget, isConfirming, setConfirming, confirmation, confirm } = useBudgetActions(month);
  return (
    <>
      <Flex gap={8} align="center" wrap data-testid="budget-actions">
        <FundingButtons rebudget={rebudget} auto={auto} setConfirming={setConfirming} isDisabled={isDisabled} />
      </Flex>
      <ConfirmPanel
        open={isConfirming}
        title={confirmation.title}
        confirmText={confirmation.confirmText}
        onConfirm={confirm}
        onClose={() => {
          setConfirming(null);
        }}
      >
        {confirmation.description}
      </ConfirmPanel>
    </>
  );
}
