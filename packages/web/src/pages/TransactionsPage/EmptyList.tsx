import { Button } from 'antd';
import { ButtonLink } from '#src/components/core/ButtonLink/ButtonLink.tsx';
import { EmptyPage } from '#src/components/core/EmptyPage.tsx';
import { NoMatches } from '#src/components/core/NoMatches.tsx';
import type { useTransactionsPage } from './useTransactionsPage.ts';
import { useTransactionsHeader } from './TransactionsHeader/useTransactionsHeader.ts';

type EmptyListProperties = Readonly<Pick<ReturnType<typeof useTransactionsPage>, 'queryText' | 'search' | 'shown' | 'isSearching'>>;

export function EmptyList({ queryText, search, shown, isSearching }: EmptyListProperties) {
  const { canAdd, add } = useTransactionsHeader(shown);
  if (isSearching) {
    return <NoMatches what="transactions" search={queryText} onSearch={search} />;
  }
  if (shown.account?.pot) {
    return <EmptyPage>Money you move in or out of this pot shows here.</EmptyPage>;
  }
  return (
    <EmptyPage
      action={
        canAdd ? <Button onClick={add}>Add your first transaction</Button> : <ButtonLink to="/settings/accounts">Add an account</ButtonLink>
      }
    >
      Transactions show here once your bank sends them or you add them yourself.
    </EmptyPage>
  );
}
