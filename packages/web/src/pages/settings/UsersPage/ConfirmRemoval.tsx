import { requirePresent } from '@budget/core';
import { ConfirmPanel } from '#src/components/core/ConfirmPanel/ConfirmPanel.tsx';
import type { useUsersPage } from './useUsersPage.ts';

type ConfirmRemovalProperties = Readonly<Pick<ReturnType<typeof useUsersPage>, 'asked' | 'close' | 'remove'>>;

export function ConfirmRemoval({ asked, close, remove }: ConfirmRemovalProperties) {
  return (
    <ConfirmPanel
      open={asked?.to === 'remove'}
      title={`Delete ${String(asked?.about.name)}?`}
      confirmText="Delete"
      danger
      onClose={close}
      onConfirm={() => {
        remove.mutate(requirePresent(asked).about);
      }}
    >
      This deletes their whole budget as well. If they want to keep it, they can export it first, in Settings under Import and export. This
      can’t be undone.
    </ConfirmPanel>
  );
}
