import { Loading } from '#src/components/Loading.tsx';
import { LoadFailed } from '#src/components/LoadFailed/LoadFailed.tsx';
import { hasText } from '@budget/core';

import { SlideIn } from '#src/components/SlideIn/SlideIn.tsx';
import { ChosenForm } from './ChosenForm.tsx';
import { useAddTransactionPage } from './useAddTransactionPage.ts';

export function AddTransactionPage() {
  const { panel, pairId, accounts, typed, bank, error } = useAddTransactionPage();
  return (
    <SlideIn isWide {...panel} title={hasText(pairId) ? 'Change the split' : 'Add transaction'}>
      {error && <LoadFailed what="your accounts" />}
      {!accounts && !error && <Loading />}
      {accounts && <ChosenForm accounts={accounts} pairId={pairId} typed={typed} bank={bank} onDone={panel.onClose} />}
    </SlideIn>
  );
}
