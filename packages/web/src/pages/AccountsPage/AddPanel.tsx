import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { AddAccountForm } from './AddAccountForm/AddAccountForm.tsx';
import type { useAccountsPage } from './useAccountsPage.ts';

type AddPanelProperties = Readonly<Pick<ReturnType<typeof useAccountsPage>, 'adding' | 'close'>>;

export function AddPanel({ adding, close }: AddPanelProperties) {
  return (
    <SlideIn
      open={adding !== null}
      onClose={close}
      title={adding === 'cash' ? 'Add cash on hand' : 'Add account'}
    >
      {adding === 'cash' && (
        <div style={{ marginBottom: 12 }}>
          <Muted>
            Cash in your wallet, budgeted like any other account. Make cash machine withdrawals
            transfers to it, by hand or with a rule.
          </Muted>
        </div>
      )}
      <AddAccountForm
        onDone={close}
        preset={adding === 'cash' ? { name: 'Cash', type: 'cash' } : undefined}
      />
    </SlideIn>
  );
}
