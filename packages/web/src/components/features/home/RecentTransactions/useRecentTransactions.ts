import { useDashboard, useCategories, useAccounts } from '#src/queries/use-queries.ts';
import { useTransactionActions } from '#src/components/domain/transactions/TransactionRow/useTransactionActions.ts';
import { useState } from 'react';
import type { DialogChoice } from '#src/components/domain/transactions/TransactionDialog/TransactionDialog.tsx';
import type { PendingTransaction } from '@budget/core';

export function useRecentTransactions() {
  const { data, error } = useDashboard();
  const categories = useCategories();
  const accounts = useAccounts().data;
  const actions = useTransactionActions();
  const [dialog, setDialog] = useState<DialogChoice>(null);
  const [pending, setPending] = useState<PendingTransaction | null>(null);
  const closeDialog = () => {
    setDialog(null);
  };
  return {
    data,
    categories,
    hasFailed: error !== null || categories.error !== null,
    accounts,
    actions,
    dialog,
    setDialog,
    closeDialog,
    pending,
    setPending,
  };
}
