import { SPLIT_CATEGORY_ID, type Transaction } from '@budget/core';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useAccounts, usePairOptions, usePendingPairOptions } from '#src/queries/use-queries.ts';
import { usePanelState } from '#src/components/core/SlideIn/usePanelRoute.ts';
import { usePairing } from './usePairing.ts';

export interface PairPickerProperties {
  readonly typed: Transaction;
  readonly onDone: () => void;
}

export function usePairPicker({ typed, onDone }: PairPickerProperties) {
  const navigate = useNavigate();
  const [isDeleting, setIsDeleting] = useState(false);
  const panel = usePanelState();
  const options = usePairOptions(typed.id);
  const { data: pending = [] } = usePendingPairOptions(typed.id);
  const accounts = useAccounts().data;
  const { pair, ...endings } = usePairing(typed.id, onDone);
  const accountName = (id: string) => accounts?.find((account) => account.id === id)?.name ?? '';
  const isOtherSplit = (bank: Pick<Transaction, 'amount'>) =>
    typed.categoryId === SPLIT_CATEGORY_ID && bank.amount !== typed.amount;
  const choose = (bank: Transaction) => {
    onDone();
    if (isOtherSplit(bank)) {
      void navigate(`/add?pair=${typed.id}&with=${bank.id}`, { state: panel });
    } else {
      pair(bank.id);
    }
  };
  return {
    options,
    pending,
    accountName,
    isOtherSplit,
    choose,
    isDeleting,
    setIsDeleting,
    ...endings,
  };
}
