import { useDashboard, useCategories, useAccounts } from '../../queries/use-queries.ts';
import { useTransactionActions } from '../TransactionRow/useTransactionActions.ts';
import { useState } from 'react';
import type { DialogChoice } from '../TransactionDialog/TransactionDialog.tsx';
import type { PendingTransaction } from '@budget/core';

export function useRecentTransactions() {
  const { data } = useDashboard();
  const categories = useCategories();
  const accounts = useAccounts().data;
  const actions = useTransactionActions();
  const [dialog, setDialog] = useState<DialogChoice>(null);
  const [pending, setPending] = useState<PendingTransaction | null>(null);
  const closeDialog = () => {
    setDialog(null);
  };
  return { data, categories, accounts, actions, dialog, setDialog, closeDialog, pending, setPending };
}
