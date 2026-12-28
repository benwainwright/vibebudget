import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { AddAccountForm } from './AddAccountForm/AddAccountForm.tsx';
import type { useAccountsPage } from './useAccountsPage.ts';

type AddPanelProperties = Readonly<Pick<ReturnType<typeof useAccountsPage>, 'adding' | 'close'>>;

function CashNote() {
  return (
    <div style={{ marginBottom: 12 }}>
      <Muted>
        Cash in your wallet. The budget sets it aside, so nothing you pay by card can count on it. Make cash machine withdrawals transfers
        to it, by hand or with a rule.
      </Muted>
    </div>
  );
}

export function AddPanel({ adding, close }: AddPanelProperties) {
  return (
    <SlideIn open={adding !== null} onClose={close} title={adding === 'cash' ? 'Add cash' : 'Add account'}>
      <AddAccountForm
        intro={adding === 'cash' && <CashNote />}
        onDone={close}
        preset={adding === 'cash' ? { name: 'Cash', type: 'cash' } : undefined}
      />
    </SlideIn>
  );
}
