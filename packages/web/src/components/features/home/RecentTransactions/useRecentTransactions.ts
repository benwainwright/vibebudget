import { useDashboard, useCategories, useAccounts } from '#src/queries/use-queries.ts';
import { useTransactionActions } from '#src/components/domain/transactions/TransactionRow/useTransactionActions.ts';
import { useState } from 'react';
import type { DialogChoice } from '#src/components/domain/transactions/TransactionDialog/TransactionDialog.tsx';

export function useRecentTransactions() {
  const { data, isLoadingError } = useDashboard();
  const categories = useCategories();
  const accounts = useAccounts().data;
  const actions = useTransactionActions();
  const [dialog, setDialog] = useState<DialogChoice>(null);
  const closeDialog = () => {
    setDialog(null);
  };
  return {
    data,
    categories,
    hasFailed: isLoadingError || categories.isLoadingError,
    accounts,
    actions,
    dialog,
    setDialog,
    closeDialog,
  };
}
