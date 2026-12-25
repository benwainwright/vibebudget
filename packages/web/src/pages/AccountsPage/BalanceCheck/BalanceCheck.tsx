import { useBalanceCheck } from './useBalanceCheck.ts';
import type { Account } from '@budget/core';

import { Flex, Typography, Button } from 'antd';
import { money } from '../../../lib/format.ts';

export const formatDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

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
      <Typography.Text type="warning" style={{ fontSize: 12 }} title="Transactions may be missing, deleted, or not yet sent by the bank">
        Bank says {money(account.bankBalance, account.currency)}
      </Typography.Text>
      <Button
        size="small"
        type="link"
        title="Adds a balance adjustment today, which goes to or comes out of Ready to Assign"
        onClick={() => {
          reconcile.mutate(account.id);
        }}
      >
        Match bank
      </Button>
    </Flex>
  );
}
