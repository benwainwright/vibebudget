import { SlideIn } from '../../components/SlideIn/SlideIn.tsx';
import { Alert, Flex, Spin } from 'antd';
import { SPLIT_CATEGORY_ID } from '@budget/core';
import { HandEntryForm } from './HandEntryForm/HandEntryForm.tsx';
import { useAddTransactionPage } from './useAddTransactionPage.ts';

export function AddTransactionPage() {
  const { panel, pairId, accounts, typed, bank, isLoading, error } = useAddTransactionPage();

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
