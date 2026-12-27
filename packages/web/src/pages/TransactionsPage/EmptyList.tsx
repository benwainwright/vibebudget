import { Button } from 'antd';
import { hasText } from '@budget/core';
import { ButtonLink } from '#src/components/core/ButtonLink/ButtonLink.tsx';
import { EmptyPage } from '#src/components/core/EmptyPage.tsx';
import { NoMatches } from '#src/components/core/NoMatches.tsx';
import type { useTransactionsPage } from './useTransactionsPage.ts';
import { useTransactionsHeader } from './TransactionsHeader/useTransactionsHeader.ts';

interface EmptyListProperties extends Pick<ReturnType<typeof useTransactionsPage>, 'queryText' | 'search' | 'shown'> {
  readonly isPot: boolean;
}

export function EmptyList({ queryText, search, shown, isPot }: Readonly<EmptyListProperties>) {
  const { canAdd, add } = useTransactionsHeader(shown);
  if (hasText(queryText)) {
    return <NoMatches what="transactions" search={queryText} onSearch={search} />;
  }
  if (isPot) {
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
