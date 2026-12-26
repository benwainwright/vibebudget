import type { Month } from '@budget/core';
import { Flex } from 'antd';
import { ConfirmPanel } from '#src/components/ConfirmPanel/ConfirmPanel.tsx';
import { FundingButtons } from '#src/pages/BudgetPage/FundingButtons.tsx';
import { useBudgetActions } from './useBudgetActions.ts';

interface BudgetActionsProperties {
  readonly month: Month;
}

export function BudgetActions({ month }: BudgetActionsProperties) {
  const { auto, rebudget, isConfirming, setConfirming, confirmation, confirm } = useBudgetActions(month);
  return (
    <>
      <Flex gap={8} align="center" wrap data-testid="budget-actions">
        <FundingButtons rebudget={rebudget} auto={auto} setConfirming={setConfirming} />
      </Flex>
      <ConfirmPanel
        open={isConfirming}
        title={confirmation.title}
        confirmText={confirmation.confirmText}
        cancelText="Keep"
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
