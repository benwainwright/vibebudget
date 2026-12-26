import type { BudgetCategoryLine, Minor, Month } from '@budget/core';
import { ConfirmPanel } from '#src/components/ConfirmPanel/ConfirmPanel.tsx';
import { ResetButtons } from './ResetButtons.tsx';
import { useSummaryResets } from './useSummaryResets.ts';

export interface SummaryResetsProperties {
  readonly month: Month;
  readonly categories: readonly BudgetCategoryLine[];
  readonly overfunded: Minor | null;
}

export function SummaryResets(properties: SummaryResetsProperties) {
  const { isConfirming, confirmation, confirm, ...buttons } = useSummaryResets(properties);
  const close = () => {
    buttons.setConfirming(null);
  };
  return (
    <>
      <ResetButtons {...buttons} />
      <ConfirmPanel
        open={isConfirming}
        title={confirmation.title}
        confirmText="Reset"
        cancelText="Keep"
        onConfirm={confirm}
        onClose={close}
      >
        {confirmation.description}
      </ConfirmPanel>
    </>
  );
}
