import { Alert, Flex } from 'antd';
import { Loading } from '#src/components/Loading.tsx';
import { Muted } from '#src/components/Muted.tsx';
import { TransactionsPage } from '#src/pages/TransactionsPage/TransactionsPage.tsx';
import { PotHeader } from './PotHeader.tsx';
import { PotNote } from './PotNote.tsx';
import { PotSpending } from './PotSpending/PotSpending.tsx';
import { usePotPage } from './usePotPage.ts';

export function PotPage() {
  const { accounts, categories, pot, holds, isLoading } = usePotPage();

  if (accounts.error) {
    return <Alert type="error" title={accounts.error.message} />;
  }
  if (isLoading) {
    return <Loading />;
  }
  if (!pot) {
    return <Muted>This pot’s transactions show here after its account next syncs with the bank.</Muted>;
  }
  return (
    <Flex vertical gap={16}>
      <PotHeader pot={pot} />
      <PotNote pot={pot} holds={holds} />
      {holds.length === 0 && categories && <PotSpending key={pot.id} pot={pot} {...categories} />}
      <TransactionsPage pot={pot.id} />
    </Flex>
  );
}
