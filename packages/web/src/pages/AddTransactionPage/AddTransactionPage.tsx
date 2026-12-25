import { hasText } from '@budget/core';
import { Alert, Flex, Spin } from 'antd';
import { SlideIn } from '#src/components/SlideIn/SlideIn.tsx';
import { ChosenForm } from './ChosenForm.tsx';
import { useAddTransactionPage } from './useAddTransactionPage.ts';

export function AddTransactionPage() {
  const { panel, pairId, accounts, typed, bank, error } = useAddTransactionPage();
  return (
    <SlideIn {...panel} title={hasText(pairId) ? 'Change the split' : 'Add a transaction'}>
      {error && <Alert type="error" title={error.message} />}
      {!accounts && !error && (
        <Flex justify="center">
          <Spin />
        </Flex>
      )}
      {accounts && <ChosenForm accounts={accounts} pairId={pairId} typed={typed} bank={bank} onDone={panel.onClose} />}
    </SlideIn>
  );
}
