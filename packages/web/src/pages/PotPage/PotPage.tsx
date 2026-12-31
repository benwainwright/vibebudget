import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';

import { Loading } from '#src/components/core/Loading.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { TransactionsPage } from '#src/pages/TransactionsPage/TransactionsPage.tsx';
import { usePotPage } from './usePotPage.ts';

export function PotPage() {
  const { accounts, pot } = usePotPage();

  if (accounts.isLoadingError) {
    return <LoadFailed what="this pot" />;
  }
  if (accounts.isPending) {
    return <Loading />;
  }
  if (!pot) {
    return <Muted>This pot’s transactions show here after its account next syncs with the bank.</Muted>;
  }
  return <TransactionsPage pot={pot} />;
}
