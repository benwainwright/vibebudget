import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import type { Account } from '@budget/core';
import { Flex } from 'antd';
import type { ReactNode } from 'react';
import { Outdated } from '#src/components/core/Outdated/Outdated.tsx';
import { QueryInput } from '#src/components/domain/rules/QueryInput/QueryInput.tsx';
import { PotHeader } from '#src/pages/PotPage/PotHeader.tsx';
import { BulkActions } from './BulkActions/BulkActions.tsx';
import { EndOfList } from './EndOfList.tsx';
import { ListOptions } from './ListOptions.tsx';
import { PageDialog } from './PageDialog.tsx';
import { TransactionList } from './TransactionList.tsx';
import { TransactionsHeader } from './TransactionsHeader/TransactionsHeader.tsx';
import { useTransactionsPage } from './useTransactionsPage.ts';

export interface TransactionsPageProperties {
  readonly pot?: Account;
  readonly options?: ReactNode;
}

export function TransactionsPage({ pot, options }: TransactionsPageProperties = {}) {
  const page = useTransactionsPage(pot?.id);
  const beside = <ListOptions {...page}>{options}</ListOptions>;
  const searchFor = (query: string) => {
    page.search(query, true);
  };
  return (
    <Flex vertical gap={16}>
      {pot ? (
        <PotHeader pot={pot} beside={beside} />
      ) : (
        <TransactionsHeader shown={page.shown} beside={beside} />
      )}
      <QueryInput value={page.queryText} onSearch={searchFor} valuesFor={page.valuesFor} />
      {page.transactions.error && <LoadFailed what="your transactions" />}
      <Outdated isOutdated={page.isOutdated}>
        <TransactionList {...page} />
      </Outdated>
      <BulkActions {...page} onClear={page.pickNone} />
      <EndOfList {...page} isPot={pot !== undefined} />
      <PageDialog {...page} />
    </Flex>
  );
}
