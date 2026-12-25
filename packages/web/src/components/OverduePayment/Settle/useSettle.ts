import { useState } from 'react';
import { useOverdueOptions, useAccounts } from '../../../queries/use-queries.ts';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { notifySuccess } from '../../../notify/notify.ts';
import { formatDate, money } from '../../../lib/format.ts';
import { SETTLING_AFFECTS } from '../settling-affects.ts';
import { updateUpcoming } from '../../../cache/home-lists.ts';
import { type Transaction, originalPayee } from '@budget/core';
import { type SettleProperties } from './Settle.tsx';

export function useSettle({ payment, onDone }: SettleProperties) {
  const [search, setSearch] = useState('');
  const options = useOverdueOptions(payment.recurringId, payment.date);
  const accounts = useAccounts();
  const accountName = (id: string) => accounts.data?.find((account) => account.id === id)?.name ?? '';
  const settle = useOptimistic({
    mutationFn: async (transactionId: string | null) => {
      const settled = await unwrap(
        client.recurring[':id'].payments[':date'].$post({
          param: { id: payment.recurringId, date: payment.date },
          json: { transactionId },
        }),
      );
      notifySuccess(
        `${transactionId === null ? 'Dismissed' : 'Matched'} ${payment.name}, due ${formatDate(payment.date)}. You can undo this on the Scheduled page.`,
      );
      return settled;
    },
    affects: SETTLING_AFFECTS,
    update: (queryClient) => {
      updateUpcoming(queryClient, (other) => (other.recurringId === payment.recurringId && other.date === payment.date ? null : other));
    },
  });
  const choose = (transactionId: string | null) => {
    onDone();
    settle.mutate(transactionId);
  };
  const wanted = search.trim().toLowerCase();
  const found = (options.data ?? []).filter(
    (option: Transaction) =>
      `${originalPayee(option)} ${option.memo}`.toLowerCase().includes(wanted) || money(Math.abs(option.amount)).includes(wanted),
  );
  return { search, setSearch, options, accountName, choose, found };
}
