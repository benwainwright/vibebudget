import { Explained } from '#src/components/core/Explained/Explained.tsx';
import { getDatePartOf, hasText, type Account } from '@budget/core';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatDate } from '#src/lib/format.ts';
import { LinkedStatus } from './LinkedStatus.tsx';

interface BankStatusProperties {
  readonly account: Account;
}

export function BankStatus({ account }: BankStatusProperties) {
  if (account.bank) {
    return <LinkedStatus bank={account.bank} />;
  }
  if (!hasText(account.lastSyncedAt)) {
    return <Muted small>Manual</Muted>;
  }
  return (
    <Explained label="Not linked" text="Link Monzo again to carry on syncing from here.">
      <Muted small>Not linked · synced to {formatDate(getDatePartOf(account.lastSyncedAt))}</Muted>
    </Explained>
  );
}
