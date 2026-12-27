import { EmptyPage } from '#src/components/EmptyPage.tsx';
import { NoMatches } from '#src/components/NoMatches.tsx';
import { ToTransactions } from '#src/components/ToTransactions.tsx';

interface NoPayeesProperties {
  readonly isAny: boolean;
  readonly search: string;
}

export function NoPayees({ isAny, search }: NoPayeesProperties) {
  return isAny ? (
    <NoMatches what="payees" search={search} />
  ) : (
    <EmptyPage action={<ToTransactions />}>Everyone you pay or are paid by shows here once you have transactions.</EmptyPage>
  );
}
