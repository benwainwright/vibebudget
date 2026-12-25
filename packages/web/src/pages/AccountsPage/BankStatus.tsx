import { hasText, type Account } from '@budget/core';
import { Muted } from '#src/components/Muted.tsx';
import { formatDate } from './BalanceCheck/BalanceCheck.tsx';
import { LinkedStatus } from './LinkedStatus.tsx';

interface BankStatusProperties {
  readonly account: Account;
}

export function BankStatus({ account }: BankStatusProperties) {
  if (account.bank) {
    return <LinkedStatus accountId={account.id} bank={account.bank} />;
  }
  if (!hasText(account.lastSyncedAt)) {
    return <Muted>Manual</Muted>;
  }
  return (
    <span title="Link Monzo again to carry on syncing from here">
      <Muted small>Not linked · synced to {formatDate(account.lastSyncedAt)}</Muted>
    </span>
  );
}
