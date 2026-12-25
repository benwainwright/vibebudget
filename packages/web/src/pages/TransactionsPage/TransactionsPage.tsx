import { MoreTransactions } from './MoreTransactions/MoreTransactions.tsx';
import { TransactionList } from './TransactionList/TransactionList.tsx';

import { TransactionsHeader } from './TransactionsHeader/TransactionsHeader.tsx';
import { Loading } from '../../components/Loading/Loading.tsx';
import { Flex, Alert } from 'antd';

import { TransactionDialog } from '../../components/TransactionDialog/TransactionDialog.tsx';

import { SwitchField } from '../../components/SwitchField/SwitchField.tsx';

import { QueryInput } from '../../components/QueryInput/QueryInput.tsx';
import { Muted } from '../../components/Muted/Muted.tsx';

import { BulkActions } from './BulkActions/BulkActions.tsx';

import { useTransactionsPage } from './useTransactionsPage.ts';

export interface TransactionsPageProperties {
  readonly pot?: string | undefined;
}

export function TransactionsPage({ pot }: TransactionsPageProperties = {}) {
  const {
    navigate,
    panel,
    screens,
    accounts,
    accountId,
    queryText,
    sort,
    order,
    tags,
    transactions,
    rows,
    valuesFor,
    actions,
    dialog,
    setDialog,
    drawn,
    showMore,
    collapse,
    setCollapse,
    openDays,
    toggleDay,
    setPicked,
    pick,
    search,
    sortBy,
    categoryList,
    isShowBalance,
    context,
    canCollapse,
    entries,
    shownEntries,
    shownRows,
    selected,
    isAllShownPicked,
    account,
    pendingRows,
  } = useTransactionsPage({ pot });

  const collapseSwitch = canCollapse && <SwitchField label="Collapse transfers" checked={collapse} onChange={setCollapse} />;

  return (
    <Flex vertical gap={16}>
      {pot && collapseSwitch}
      {!pot && (
        <TransactionsHeader
          account={account}
          screens={screens}
          accounts={accounts}
          navigate={navigate}
          panel={panel}
          collapseSwitch={collapseSwitch}
        />
      )}
      <QueryInput
        value={queryText}
        onSearch={(query) => {
          search(query, true);
        }}
        valuesFor={valuesFor}
      />
      {pendingRows.length > 0 && (
        <Muted small>
          Pending card payments aren’t in the account’s balance or the budget until the bank settles them, usually within a few days. A
          category you choose for one is kept for when it settles.
        </Muted>
      )}
      {transactions.error && <Alert type="error" title={transactions.error.message} />}

      <TransactionList
        accountId={accountId}
        isShowBalance={isShowBalance}
        sort={sort}
        order={order}
        sortBy={sortBy}
        isAllShownPicked={isAllShownPicked}
        selected={selected}
        shownRows={shownRows}
        pick={pick}
        pendingRows={pendingRows}
        context={context}
        shownEntries={shownEntries}
        openDays={openDays}
        toggleDay={toggleDay}
      />
      <BulkActions
        selected={selected}
        groups={context.groups}
        categories={categoryList}
        accounts={accounts.data ?? []}
        knownTags={(tags.data ?? []).map((item) => item.tag)}
        onClear={() => {
          setPicked(new Set());
        }}
      />
      {transactions.isPending && <Loading />}
      <MoreTransactions drawn={drawn} entries={entries} transactions={transactions} showMore={showMore} />
      {transactions.data && rows.length === 0 && (
        <Muted>{pot ? 'No money has moved in or out of this pot yet.' : 'No transactions.'}</Muted>
      )}

      <TransactionDialog
        onDialog={setDialog}
        dialog={dialog}
        accounts={accounts.data}
        groups={context.groups}
        categories={categoryList}
        onSplit={actions.split}
        onClose={() => {
          setDialog(null);
        }}
      />
    </Flex>
  );
}
