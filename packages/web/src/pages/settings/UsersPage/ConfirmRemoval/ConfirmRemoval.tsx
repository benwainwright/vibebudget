import { ConfirmPanel } from '../../../../components/ConfirmPanel/ConfirmPanel.tsx';
import type { User } from '@budget/core';
import type { useUsersPage } from '../useUsersPage.ts';

type ConfirmRemovalProperties = Readonly<Pick<ReturnType<typeof useUsersPage>, 'asked' | 'close' | 'remove'>>;

export function ConfirmRemoval({ asked, close, remove }: ConfirmRemovalProperties) {
  return (
    <ConfirmPanel
      open={asked?.to === 'remove'}
      title={`Remove ${String(asked?.about.name)}?`}
      confirmText="Remove for good"
      cancelText="Keep"
      danger
      onClose={close}
      onConfirm={() => {
        remove.mutate((asked as { about: User }).about);
      }}
    >
      This deletes their whole budget as well, and can’t be undone. If they want to keep it, they can export it first, in Settings under
      Import and export.
    </ConfirmPanel>
  );
}
