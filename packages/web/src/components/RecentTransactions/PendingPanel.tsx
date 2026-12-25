import type { CategoryGroup, Category, Account } from '@budget/core';
import { SlideIn } from '#src/components/SlideIn/SlideIn.tsx';
import { PendingForm } from './PendingForm/PendingForm.tsx';
import type { useRecentTransactions } from './useRecentTransactions.ts';

interface PendingPanelProperties extends Pick<ReturnType<typeof useRecentTransactions>, 'pending' | 'setPending' | 'actions'> {
  readonly lists: { readonly groups: CategoryGroup[]; readonly categories: Category[]; readonly accounts: Account[] | undefined };
}

export function PendingPanel({ pending, setPending, actions, lists }: Readonly<PendingPanelProperties>) {
  return (
    <SlideIn
      open={pending !== null}
      onClose={() => {
        setPending(null);
      }}
      title={`Edit ${String(pending?.payee)}`}
    >
      {pending && (
        <PendingForm
          payment={pending}
          {...lists}
          actions={actions}
          onDone={() => {
            setPending(null);
          }}
        />
      )}
    </SlideIn>
  );
}
