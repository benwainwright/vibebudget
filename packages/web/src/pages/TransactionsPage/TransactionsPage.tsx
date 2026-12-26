import { hasText } from '@budget/core';
import { Alert, Flex } from 'antd';
import { Outdated } from '#src/components/Outdated/Outdated.tsx';
import { QueryInput } from '#src/components/QueryInput/QueryInput.tsx';
import { BulkActions } from './BulkActions/BulkActions.tsx';
import { EndOfList } from './EndOfList.tsx';
import { ListControls } from './ListControls.tsx';
import { PageDialog } from './PageDialog.tsx';
import { TransactionList } from './TransactionList.tsx';
import { TransactionsHeader } from './TransactionsHeader/TransactionsHeader.tsx';
import { useTransactionsPage } from './useTransactionsPage.ts';

export interface TransactionsPageProperties {
  readonly pot?: string | undefined;
}

export function TransactionsPage({ pot }: TransactionsPageProperties = {}) {
  const page = useTransactionsPage({ pot });
  const controls = <ListControls {...page} />;
  const searchFor = (query: string) => {
    page.search(query, true);
  };
  return (
    <Flex vertical gap={16}>
      {hasText(pot) ? <Flex align="center">{controls}</Flex> : <TransactionsHeader shown={page.shown}>{controls}</TransactionsHeader>}
      <QueryInput value={page.queryText} onSearch={searchFor} valuesFor={page.valuesFor} />
      {page.transactions.error && <Alert type="error" title={page.transactions.error.message} />}
      <Outdated isOutdated={page.isOutdated}>
        <TransactionList {...page} />
      </Outdated>
      <BulkActions {...page} onClear={page.pickNone} />
      <EndOfList {...page} pot={pot} />
      <PageDialog {...page} />
    </Flex>
  );
}
