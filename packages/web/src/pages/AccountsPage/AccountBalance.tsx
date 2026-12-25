import type { Account } from '@budget/core';
import type { ReactNode } from 'react';
import { Amount } from '../../components/Amount.tsx';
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
      {children && <div style={{ marginTop: 4 }}>{children}</div>}
    </>
  );
}
