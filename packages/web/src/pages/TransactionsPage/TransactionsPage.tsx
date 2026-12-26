import { hasText } from '@budget/core';
import { Alert, Flex } from 'antd';
import { Outdated } from '#src/components/Outdated/Outdated.tsx';
import { QueryInput } from '#src/components/QueryInput/QueryInput.tsx';
import { SwitchField } from '#src/components/SwitchField.tsx';
import { BulkActions } from './BulkActions/BulkActions.tsx';
import { EndOfList } from './EndOfList.tsx';
import { PageDialog } from './PageDialog.tsx';
import { TransactionList } from './TransactionList.tsx';
import { TransactionsHeader } from './TransactionsHeader/TransactionsHeader.tsx';
import { useTransactionsPage } from './useTransactionsPage.ts';

export interface TransactionsPageProperties {
  readonly pot?: string | undefined;
}

export function TransactionsPage({ pot }: TransactionsPageProperties = {}) {
  const page = useTransactionsPage({ pot });
  const collapseSwitch = page.canCollapse && <SwitchField label="Collapse transfers" checked={page.collapse} onChange={page.setCollapse} />;
  const searchFor = (query: string) => {
    page.search(query, true);
  };
  return (
    <Flex vertical gap={16}>
      {hasText(pot) ? collapseSwitch : <TransactionsHeader shown={page.shown}>{collapseSwitch}</TransactionsHeader>}
      <QueryInput value={page.queryText} onSearch={searchFor} valuesFor={page.valuesFor} />
      {page.transactions.error && <Alert type="error" title={page.transactions.error.message} />}
      <Outdated isOutdated={page.isOutdated}>
        <TransactionList {...page} />
      </Outdated>
      <BulkActions selected={page.selected} context={page.context} onClear={page.pickNone} />
      <EndOfList {...page} pot={pot} />
      <PageDialog {...page} />
    </Flex>
  );
}
