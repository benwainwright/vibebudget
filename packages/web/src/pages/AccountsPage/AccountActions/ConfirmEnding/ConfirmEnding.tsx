import { ConfirmPanel } from '../../../../components/ConfirmPanel/ConfirmPanel.tsx';
import type { useAccountActions } from '../useAccountActions.ts';
import type { AccountActionsProperties } from '../AccountActions.tsx';

type ConfirmEndingProperties = Readonly<
  Pick<ReturnType<typeof useAccountActions>, 'confirming' | 'unlink' | 'remove' | 'setConfirming'> &
    Pick<AccountActionsProperties, 'account'>
>;

export function ConfirmEnding({ confirming, unlink, remove, setConfirming, account }: ConfirmEndingProperties) {
  return (
    <ConfirmPanel
      open={confirming === 'unlink' || confirming === 'delete'}
      title={confirming === 'unlink' ? `Unlink ${account.name}?` : `Delete ${account.name}?`}
      confirmText={confirming === 'unlink' ? 'Unlink' : 'Delete'}
      cancelText="Cancel"
      danger={confirming === 'delete'}
      onConfirm={() => {
        (confirming === 'unlink' ? unlink : remove).mutate(account.id);
      }}
      onClose={() => {
        setConfirming(null);
      }}
    >
      {confirming === 'unlink'
        ? 'It stops syncing and the app forgets its access to Monzo. The account and its transactions stay, as a manual account. Linking Monzo again picks it back up.'
        : 'The account and all its transactions are deleted, which changes your budget. This can’t be undone.'}
    </ConfirmPanel>
  );
}
