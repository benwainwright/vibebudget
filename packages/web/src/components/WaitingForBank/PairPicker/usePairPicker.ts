import { SPLIT_CATEGORY_ID, type PendingTransaction, type Transaction } from '@budget/core';
import { useNavigate } from 'react-router';
import { useAccounts, usePairOptions, usePendingPairOptions } from '../../../queries/use-queries.ts';
import { usePanelState } from '../../SlideIn/usePanelRoute.ts';
import { usePairing } from './usePairing.ts';

export interface PairPickerProperties {
  readonly typed: Transaction;
  readonly onDone: () => void;
}

export function usePairPicker({ typed, onDone }: PairPickerProperties) {
  const navigate = useNavigate();
  const panel = usePanelState();
  const options = usePairOptions(typed.id);
  const { data: pending = [] } = usePendingPairOptions(typed.id);
  const accounts = useAccounts().data;
  const { pair, pairPending, keep, remove } = usePairing(typed.id);
  const accountName = (id: string) => accounts?.find((account) => account.id === id)?.name ?? '';
  const isOtherSplit = (bank: Pick<Transaction, 'amount'>) => typed.categoryId === SPLIT_CATEGORY_ID && bank.amount !== typed.amount;
  return {
    options,
    pending,
    accountName,
    isOtherSplit,
    choose: (bank: Transaction) => {
      onDone();
      if (isOtherSplit(bank)) void navigate(`/add?pair=${typed.id}&with=${bank.id}`, { state: panel });
      else pair.mutate(bank.id);
    },
    choosePending: (payment: PendingTransaction) => {
      onDone();
      pairPending.mutate(payment);
    },
    keepTyped: () => {
      onDone();
      keep.mutate(undefined);
    },
    removeTyped: () => {
      onDone();
      remove.mutate(undefined);
    },
  };
}
