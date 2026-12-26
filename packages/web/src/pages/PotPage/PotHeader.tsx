import type { Account } from '@budget/core';
import { Typography } from 'antd';
import type { ReactNode } from 'react';
import { Amount } from '#src/components/Amount.tsx';
import { PageHeader } from '#src/components/PageHeader/PageHeader.tsx';

interface PotHeaderProperties {
  readonly pot: Account;
  readonly beside: ReactNode;
}

export function PotHeader({ pot, beside }: PotHeaderProperties) {
  return (
    <PageHeader
      title={pot.name}
      beside={beside}
      extra={
        <Typography.Text style={{ fontSize: 20 }} data-testid="pot-balance">
          <Amount value={pot.balance} currency={pot.currency} strong />
        </Typography.Text>
      }
    />
  );
}
