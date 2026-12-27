import { EmptyPage } from '#src/components/core/EmptyPage.tsx';
import { ToTransactions } from '#src/components/domain/transactions/ToTransactions.tsx';

export function NoSpending() {
  return (
    <EmptyPage action={<ToTransactions />}>
      Nothing was spent or paid in between these dates. Reports are made from the transactions in
      your accounts.
    </EmptyPage>
  );
}
