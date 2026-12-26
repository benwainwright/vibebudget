import { Alert } from 'antd';
import { Loading } from '#src/components/Loading.tsx';
import { Muted } from '#src/components/Muted.tsx';
import { TransactionsPage } from '#src/pages/TransactionsPage/TransactionsPage.tsx';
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
    <TransactionsPage pot={pot} options={holds.length === 0 && categories && <PotSpending key={pot.id} pot={pot} {...categories} />} />
  );
}
