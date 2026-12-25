import { Alert } from 'antd';
import { Muted } from '../../components/Muted.tsx';
import type { useTransactionsPage } from './useTransactionsPage.ts';

type ListNotesProperties = Readonly<Pick<ReturnType<typeof useTransactionsPage>, 'pendingRows' | 'transactions'>>;

export function ListNotes({ pendingRows, transactions }: ListNotesProperties) {
  return (
    <>
      {pendingRows.length > 0 && (
        <Muted small>
          Pending card payments aren’t in the account’s balance or the budget until the bank settles them, usually within a few days. A
          category you choose for one is kept for when it settles.
        </Muted>
      )}
      {transactions.error && <Alert type="error" title={transactions.error.message} />}
    </>
  );
}
