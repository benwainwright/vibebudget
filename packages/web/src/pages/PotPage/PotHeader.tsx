import type { Account } from '@budget/core';
import type { ReactNode } from 'react';
import { HeaderBalance } from '#src/components/domain/monzo/HeaderBalance.tsx';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';

interface PotHeaderProperties {
  readonly pot: Account;
  readonly beside: ReactNode;
}

export function PotHeader({ pot, beside }: PotHeaderProperties) {
  return <PageHeader title={pot.name} beside={beside} extra={<HeaderBalance account={pot} />} />;
}
