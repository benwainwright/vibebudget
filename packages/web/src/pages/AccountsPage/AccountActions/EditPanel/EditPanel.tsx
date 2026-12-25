import { SlideIn } from '../../../../components/SlideIn/SlideIn.tsx';
import { EditAccountForm } from '../../EditAccountForm/EditAccountForm.tsx';
import type { useAccountActions } from '../useAccountActions.ts';
import type { AccountActionsProperties } from '../AccountActions.tsx';

type EditPanelProperties = Readonly<
  Pick<ReturnType<typeof useAccountActions>, 'confirming' | 'setConfirming'> & Pick<AccountActionsProperties, 'account'>
>;

export function EditPanel({ confirming, setConfirming, account }: EditPanelProperties) {
  return (
    <SlideIn
      open={confirming === 'edit'}
      onClose={() => {
        setConfirming(null);
      }}
      title={`Edit ${account.name}`}
    >
      <EditAccountForm
        account={account}
        onDone={() => {
          setConfirming(null);
        }}
      />
    </SlideIn>
  );
}
