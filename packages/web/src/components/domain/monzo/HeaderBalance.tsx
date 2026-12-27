import type { Account } from '@budget/core';
import { Typography } from 'antd';
import { Amount } from '#src/components/domain/money/Amount.tsx';

const NOT_KNOWN_YET = '\u{A0}';

interface HeaderBalanceProperties {
  readonly account: Account | undefined;
}

export function HeaderBalance({ account }: HeaderBalanceProperties) {
  return (
    <Typography.Text style={{ fontSize: '1.25rem' }} data-testid="shown-balance">
      {account ? (
        <Amount value={account.balance} currency={account.currency} strong />
      ) : (
        NOT_KNOWN_YET
      )}
    </Typography.Text>
  );
}
