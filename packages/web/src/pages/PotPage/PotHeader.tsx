import type { Account } from '@budget/core';
import { Typography } from 'antd';
import { Amount } from '#src/components/Amount.tsx';
import { PageHeader } from '#src/components/PageHeader/PageHeader.tsx';

interface PotHeaderProperties {
  readonly pot: Account;
}

export function PotHeader({ pot }: PotHeaderProperties) {
  return (
    <PageHeader
      title={pot.name}
      extra={
        <Typography.Text style={{ fontSize: 20 }} data-testid="pot-balance">
          <Amount value={pot.balance} currency={pot.currency} strong />
        </Typography.Text>
      }
    />
  );
}
