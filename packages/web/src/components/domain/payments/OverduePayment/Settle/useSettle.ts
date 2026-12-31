import { useState } from 'react';
import { useOverdueOptions, useAccounts } from '#src/queries/use-queries.ts';
import { formatMoneyAmount } from '#src/lib/format.ts';
import { getPayeeName } from '#src/lib/payee-name.ts';
import { useSettlePayment } from './useSettlePayment.ts';
import { type Transaction, getOriginalPayee } from '@budget/core';
import type { SettleProperties } from './Settle.tsx';

const withoutCommas = (text: string) => text.replaceAll(',', '');

export function useSettle({ payment, onDone }: SettleProperties) {
  const [search, setSearch] = useState('');
  const options = useOverdueOptions(payment.recurringId, payment.date);
  const accounts = useAccounts();
  const getAccountName = (id: string) => accounts.data?.find((account) => account.id === id)?.name ?? '';
  const settle = useSettlePayment(payment);
  const choose = (transactionId: string | null) => {
    onDone();
    settle.mutate(transactionId);
  };
  const wanted = search.trim().toLowerCase();
  const found = (options.data ?? []).filter(
    (option: Transaction) =>
      `${getPayeeName(option)} ${getOriginalPayee(option)} ${option.memo}`.toLowerCase().includes(wanted) ||
      withoutCommas(formatMoneyAmount(Math.abs(option.amount))).includes(withoutCommas(wanted)),
  );
  return { search, setSearch, options, accountName: getAccountName, choose, found };
}
