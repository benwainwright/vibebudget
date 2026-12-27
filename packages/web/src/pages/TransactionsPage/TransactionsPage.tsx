import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import type { Account } from '@budget/core';
import { Flex } from 'antd';
import { Outdated } from '#src/components/core/Outdated/Outdated.tsx';
import { BulkActions } from './BulkActions/BulkActions.tsx';
import { EndOfList } from './EndOfList.tsx';
import { ListOptions } from './ListOptions.tsx';
import { PageDialog } from './PageDialog.tsx';
import { PotSpending } from './PotSpending/PotSpending.tsx';
import { SearchAndSet } from './SearchAndSet/SearchAndSet.tsx';
import { TransactionList } from './TransactionList.tsx';
import { TransactionsHeader } from './TransactionsHeader/TransactionsHeader.tsx';
import { useTransactionsPage } from './useTransactionsPage.ts';

export interface TransactionsPageProperties {
  readonly pot?: Account;
}

export function TransactionsPage({ pot }: TransactionsPageProperties = {}) {
  const page = useTransactionsPage(pot?.id);
  const shownPot = page.shown.account?.pot && page.shown.account;
  const beside = <ListOptions {...page}>{shownPot && <PotSpending key={shownPot.id} pot={shownPot} />}</ListOptions>;
  const searchFor = (query: string) => {
    page.search(query, true);
  };
  return (
    <Flex vertical gap={16}>
      <TransactionsHeader shown={page.shown} beside={beside} />
      <SearchAndSet shown={page.shown} value={page.queryText} onSearch={searchFor} valuesFor={page.valuesFor} />
      {page.transactions.error && <LoadFailed what="your transactions" />}
      <Outdated isOutdated={page.isOutdated}>
        <TransactionList {...page} />
      </Outdated>
      <BulkActions {...page} onClear={page.pickNone} />
      <EndOfList {...page} />
      <PageDialog {...page} />
    </Flex>
  );
}
