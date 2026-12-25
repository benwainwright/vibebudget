import { type ScheduledPayment, type Transaction, originalPayee } from '@budget/core';
import { useState } from 'react';
import { useOverdueOptions, useAccounts } from '../../../queries/use-queries.ts';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { notifySuccess } from '../../../notify/notify.ts';
import { formatDate, money } from '../../../lib/format.ts';
import { SETTLING_AFFECTS } from '../settling-affects.ts';
import { updateUpcoming } from '../../../cache/home-lists.ts';
import { Flex, Typography, Button, Alert, Spin, Input } from 'antd';
import { Amount } from '../../Amount/Amount.tsx';
import { Muted } from '../../Muted/Muted.tsx';

const SHOWN = 10;

export function Settle({ payment, onDone }: { payment: ScheduledPayment; onDone: () => void }) {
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

  return (
    <Flex vertical gap={16}>
      <Flex vertical gap={2}>
        <Typography.Text>
          {payment.amount !== null && (
            <>
              <Amount value={payment.amount} /> was{' '}
            </>
          )}
          {payment.amount === null ? 'Due' : 'due'} on {formatDate(payment.date)}, and no transaction has matched it.
        </Typography.Text>
        <Muted small>
          If it arrived, pick the transaction that paid it. If it isn’t coming, dismiss it: later payments stay scheduled.
        </Muted>
      </Flex>
      <Button
        onClick={() => {
          choose(null);
        }}
      >
        Dismiss, it isn’t coming
      </Button>
      {options.error && <Alert type="error" title={options.error.message} />}
      {options.isPending && (
        <Flex justify="center">
          <Spin size="small" />
        </Flex>
      )}
      {options.data?.length === 0 && <Muted>No transaction since a month before it was due could be it.</Muted>}
      {options.data && options.data.length > 0 && (
        <Flex vertical gap={8}>
          <Input
            allowClear
            placeholder="Search payee or amount"
            aria-label="Search transactions"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />
          <div role="list" aria-label="Transactions it could be">
            {found.slice(0, SHOWN).map((option) => (
              <button
                key={option.id}
                type="button"
                role="listitem"
                className="picker-option"
                onClick={() => {
                  choose(option.id);
                }}
                data-testid={`option-${originalPayee(option)}`}
              >
                <Flex vertical gap={0}>
                  <span>{originalPayee(option)}</span>
                  <Muted small>
                    {formatDate(option.date)} · {accountName(option.accountId)}
                  </Muted>
                </Flex>
                <Amount value={option.amount} />
              </button>
            ))}
          </div>
          {found.length === 0 && <Muted small>Nothing matches that search.</Muted>}
          {found.length > SHOWN && <Muted small>{found.length - SHOWN} more. Search to find them.</Muted>}
        </Flex>
      )}
    </Flex>
  );
}
