import { EmptyPage } from '#src/components/core/EmptyPage.tsx';
import { NoMatches } from '#src/components/core/NoMatches.tsx';
import { ToTransactions } from '#src/components/domain/transactions/ToTransactions.tsx';

interface NoPayeesProperties {
  readonly isAny: boolean;
  readonly search: string;
}

export function NoPayees({ isAny, search }: NoPayeesProperties) {
  return isAny ? (
    <NoMatches what="payees" search={search} />
  ) : (
    <EmptyPage action={<ToTransactions />}>
      Everyone you pay or are paid by shows here once you have transactions.
    </EmptyPage>
  );
}
