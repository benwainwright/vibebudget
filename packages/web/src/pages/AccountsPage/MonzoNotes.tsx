import { Notice } from '#src/components/core/Notice.tsx';
import type { useAccountsPage } from './useAccountsPage.ts';

type MonzoNotesProperties = Readonly<
  Pick<ReturnType<typeof useAccountsPage>, 'isServerWithoutMonzo' | 'isExpired'>
>;

export function MonzoNotes({ isServerWithoutMonzo, isExpired }: MonzoNotesProperties) {
  return (
    <>
      {isServerWithoutMonzo && (
        <Notice
          type="info"
          title="Syncing with Monzo is off. Set MONZO_CLIENT_ID and MONZO_CLIENT_SECRET on the server to link it."
        />
      )}
      {isExpired && (
        <Notice
          type="warning"
          title="Access to Monzo has lapsed"
          description="Monzo stopped sharing data, so it isn’t syncing. Press Reconnect next to the account and approve access again."
        />
      )}
    </>
  );
}
