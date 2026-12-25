import { useRoutePanel } from '../../components/SlideIn/usePanelRoute.ts';
import { useSearchParams } from 'react-router';
import { useAccounts, useAwaiting, usePairOptions } from '../../queries/use-queries.ts';
import { SlideIn } from '../../components/SlideIn/SlideIn.tsx';
import { Alert, Flex, Spin } from 'antd';
import { SPLIT_CATEGORY_ID } from '@budget/core';
import { HandEntryForm } from './HandEntryForm/HandEntryForm.tsx';

export function AddTransactionPage() {
  const panel = useRoutePanel();
  const [parameters] = useSearchParams();
  const pairId = parameters.get('pair');
  const bankId = parameters.get('with');
  const accounts = useAccounts();
  const awaiting = useAwaiting();
  const options = usePairOptions(pairId);
  const typed = awaiting.data?.find((transaction) => transaction.id === pairId);
  const bank = options.data?.find((transaction) => transaction.id === bankId);
  const isLoading = !accounts.data || (pairId !== null && (awaiting.isPending || options.isPending));
  const error = accounts.error ?? (pairId === null ? null : (awaiting.error ?? options.error));

  return (
    <SlideIn {...panel} title={pairId ? 'Change the split' : 'Add a transaction'}>
      {error && <Alert type="error" title={error.message} />}
      {isLoading && !error && (
        <Flex justify="center">
          <Spin />
        </Flex>
      )}
      {!isLoading && pairId !== null && (!typed || !bank || typed.categoryId !== SPLIT_CATEGORY_ID) && (
        <Alert type="warning" title="That transaction has been paired already, or the bank’s one is no longer there." />
      )}
      {!isLoading &&
        accounts.data &&
        (pairId === null ? (
          <HandEntryForm accounts={accounts.data} onDone={panel.onClose} />
        ) : (
          typed &&
          bank &&
          typed.categoryId === SPLIT_CATEGORY_ID && (
            <HandEntryForm accounts={accounts.data} pairing={{ typed, bank }} onDone={panel.onClose} />
          )
        ))}
    </SlideIn>
  );
}
