import { useRoutePanel } from '#src/components/core/SlideIn/usePanelRoute.ts';
import { useSearchParams } from 'react-router';
import { findLoadError } from '#src/lib/find-load-error.ts';
import { useAccounts, useAwaiting, usePairOptions } from '#src/queries/use-queries.ts';

export function useAddTransactionPage() {
  const panel = useRoutePanel();
  const [parameters] = useSearchParams();
  const pairId = parameters.get('pair');
  const bankId = parameters.get('with');
  const accounts = useAccounts();
  const awaiting = useAwaiting();
  const options = usePairOptions(pairId);
  const typed = awaiting.data?.find((transaction) => transaction.id === pairId);
  const bank = options.data?.find((transaction) => transaction.id === bankId);
  const isPairLoading = pairId !== null && (awaiting.isPending || options.isPending);
  const error = pairId === null ? findLoadError(accounts) : findLoadError(accounts, awaiting, options);
  return { panel, pairId, accounts: isPairLoading ? undefined : accounts.data, typed, bank, error };
}
