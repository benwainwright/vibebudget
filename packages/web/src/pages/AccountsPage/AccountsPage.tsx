import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Flex } from 'antd';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import { AccountsTable } from './AccountsTable.tsx';
import { AddButtons } from './AddButtons.tsx';
import { AddPanel } from './AddPanel.tsx';
import { MonzoNotes } from './MonzoNotes.tsx';
import { useAccountsPage } from './useAccountsPage.ts';

export function AccountsPage() {
  const { accounts, isLinkable, isLinked, isServerWithoutMonzo, adding, setAdding, close, isExpired, ...table } = useAccountsPage();
  return (
    <Flex vertical gap={16}>
      <PageHeader title="Accounts" extra={<AddButtons setAdding={setAdding} isLinkable={isLinkable} isLinked={isLinked} />} />
      <MonzoNotes isServerWithoutMonzo={isServerWithoutMonzo} isExpired={isExpired} />
      {accounts.isLoadingError && <LoadFailed what="your accounts" />}
      {!accounts.isLoadingError && <AccountsTable accounts={accounts} setAdding={setAdding} {...table} />}
      <AddPanel adding={adding} close={close} />
    </Flex>
  );
}
