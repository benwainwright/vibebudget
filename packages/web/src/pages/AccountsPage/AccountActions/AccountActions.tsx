import { ConfirmEnding } from './ConfirmEnding.tsx';
import { EditPanel } from './EditPanel.tsx';
import { StatementPanel } from './StatementPanel.tsx';
import { AccountMenu } from './AccountMenu.tsx';
import type { Account } from '@budget/core';

import { useAccountActions } from './useAccountActions.ts';

export interface AccountActionsProperties {
  readonly account: Account;
}

export function AccountActions({ account }: AccountActionsProperties) {
  const { confirming, setConfirming, choose, unlink, remove } = useAccountActions({ account });

  return (
    <>
      <AccountMenu choose={choose} account={account} />
      <StatementPanel confirming={confirming} setConfirming={setConfirming} account={account} />
      <EditPanel confirming={confirming} setConfirming={setConfirming} account={account} />
      <ConfirmEnding
        confirming={confirming}
        unlink={unlink}
        remove={remove}
        setConfirming={setConfirming}
        account={account}
      />
    </>
  );
}
