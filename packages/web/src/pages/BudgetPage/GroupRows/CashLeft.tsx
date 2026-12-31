import { sum } from '@budget/core';
import { useCashAccounts } from '#src/budget/useCashAccounts.ts';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';

interface CashLeftProperties {
  readonly categoryId: string;
}

export function CashLeft({ categoryId }: CashLeftProperties) {
  const accounts = useCashAccounts().filter(({ withdrawalsFrom }) => withdrawalsFrom === categoryId);
  return (
    accounts.length > 0 && (
      <Muted small>Pays for cash you take out. {formatMoneyAmount(sum(accounts.map(({ balance }) => balance)))} still in cash</Muted>
    )
  );
}
