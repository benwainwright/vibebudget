import { Alert, Flex } from 'antd';
import { Loading } from '../../components/Loading.tsx';
import { Muted } from '../../components/Muted.tsx';
import { TransactionsPage } from '../TransactionsPage/TransactionsPage.tsx';
import { PotHeader } from './PotHeader.tsx';
import { PotNote } from './PotNote.tsx';
import { PotSpending } from './PotSpending/PotSpending.tsx';
import { usePotPage } from './usePotPage.ts';

export function PotPage() {
  const { accounts, categories, pot, holds } = usePotPage();

  if (accounts.error) {
    return <Alert type="error" title={accounts.error.message} />;
  }
  if (!accounts.data) {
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
