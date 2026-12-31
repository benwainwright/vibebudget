import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import { addTip } from '#src/lib/tip.ts';
import { Explained } from '#src/components/core/Explained/Explained.tsx';
import { useBalanceCheck } from './useBalanceCheck.ts';
import type { Account } from '@budget/core';

import { Flex, Typography, Button } from 'antd';
import { formatMoneyAmount } from '#src/lib/format.ts';

export interface BalanceCheckProperties {
  readonly account: Account;
}

export function BalanceCheck({ account }: BalanceCheckProperties) {
  const reconcile = useBalanceCheck({ account });
  if (account.bankBalance === null || account.bankBalance === account.balance) {
    return null;
  }
  return (
    <Flex vertical gap={2} align="flex-end" data-testid="balance-check">
      <Explained label="Why the bank says something else" text="Transactions may be missing, deleted, or not yet sent by the bank.">
        <Typography.Text type="warning" style={{ fontSize: '0.75rem' }}>
          Bank says {formatMoneyAmount(account.bankBalance, account.currency)}
        </Typography.Text>
      </Explained>
      <Button
        size="small"
        type="link"
        {...addTip('Adds a balance adjustment today, which goes to or comes out of Ready to Assign')}
        onClick={() => {
          reconcile.mutate(account.id);
        }}
      >
        Match bank
        <SpokenOnly> for {account.name}</SpokenOnly>
      </Button>
    </Flex>
  );
}
