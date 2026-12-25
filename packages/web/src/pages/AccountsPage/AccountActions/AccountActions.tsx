import { ConfirmEnding } from './ConfirmEnding/ConfirmEnding.tsx';
import { EditPanel } from './EditPanel/EditPanel.tsx';
import { StatementPanel } from './StatementPanel/StatementPanel.tsx';
import { AccountMenu } from './AccountMenu/AccountMenu.tsx';
import type { Account } from '@budget/core';

import { useAccountActions } from './useAccountActions.ts';

export interface AccountActionsProperties {
  readonly account: Account;
}

export function AccountActions({ account }: AccountActionsProperties) {
  const { confirming, setConfirming, hide, unlink, remove } = useAccountActions({ account });

  return (
    <>
      <AccountMenu setConfirming={setConfirming} hide={hide} account={account} />
      <StatementPanel confirming={confirming} setConfirming={setConfirming} account={account} />
      <EditPanel confirming={confirming} setConfirming={setConfirming} account={account} />
      <ConfirmEnding confirming={confirming} unlink={unlink} remove={remove} setConfirming={setConfirming} account={account} />
    </>
  );
}
