import type { Account } from '@budget/core';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { SideLink } from '#src/components/core/SideLink/SideLink.tsx';

interface AccountLinkProperties {
  readonly account: Account;
  readonly isActive: boolean;
  readonly close: () => void;
  readonly warm: (accountId: string) => void;
}

export function AccountLink({ account, isActive, close, warm }: AccountLinkProperties) {
  return (
    <SideLink
      to={`/transactions?accountId=${account.id}`}
      active={isActive}
      label={account.name}
      onClick={close}
      onMouseEnter={() => {
        warm(account.id);
      }}
      right={<Amount value={account.balance} currency={account.currency} />}
    />
  );
}
