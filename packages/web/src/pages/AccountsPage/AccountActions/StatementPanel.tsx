import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { StatementForm } from '#src/pages/AccountsPage/StatementForm/StatementForm.tsx';
import type { useAccountActions } from './useAccountActions.ts';
import type { AccountActionsProperties } from './AccountActions.tsx';

type StatementPanelProperties = Readonly<
  Pick<ReturnType<typeof useAccountActions>, 'confirming' | 'setConfirming'> &
    Pick<AccountActionsProperties, 'account'>
>;

export function StatementPanel({ confirming, setConfirming, account }: StatementPanelProperties) {
  return (
    <SlideIn
      open={confirming === 'statement'}
      onClose={() => {
        setConfirming(null);
      }}
      title={`Fill gaps in ${account.name}`}
    >
      <StatementForm
        account={account}
        onDone={() => {
          setConfirming(null);
        }}
      />
    </SlideIn>
  );
}
