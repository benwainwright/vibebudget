import { hasContent } from '#src/lib/has-content.ts';
import type { Account } from '@budget/core';
import type { ReactNode } from 'react';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { BalanceCheck } from './BalanceCheck/BalanceCheck.tsx';

interface AccountBalanceProperties {
  readonly account: Account;
  readonly children: ReactNode;
}

export function AccountBalance({ account, children }: AccountBalanceProperties) {
  return (
    <>
      <Amount value={account.balance} currency={account.currency} strong />
      <BalanceCheck account={account} />
      {hasContent(children) && <div style={{ marginTop: 4 }}>{children}</div>}
    </>
  );
}
