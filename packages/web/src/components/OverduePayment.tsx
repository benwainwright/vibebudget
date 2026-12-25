import { originalPayee, type ScheduledPayment, type Transaction } from '@budget/core';
import { CheckCircleOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Input, Spin, Typography } from 'antd';
import { useState } from 'react';
import { client, unwrap } from '../api.ts';
import { updateUpcoming } from '../cache.ts';
import { formatDate, money } from '../format.ts';
import { notifySuccess } from '../notify.ts';
import { useAccounts, useOptimistic, useOverdueOptions } from '../queries.ts';
import { Amount, Muted } from '../ui.tsx';
import { SlideIn } from './SlideIn.tsx';

/** What matching or dismissing a scheduled payment changes. */
export const SETTLING_AFFECTS = [['dashboard'], ['recurring'], ['transactions'], ['budget'], ['reports']];

/** How many transactions to list at once; searching finds the rest. */
const SHOWN = 10;

/** Matches the payment to the transaction that paid it, or dismisses it. */
function Settle({ payment, onDone }: { payment: ScheduledPayment; onDone: () => void }) {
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
      // Here, as the drawer it was chosen in has closed by now.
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

/** Beside an overdue payment that's coming up: opens a drawer to match it to a transaction, or dismiss it. */
export function OverduePayment({ payment }: { payment: ScheduledPayment }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="text"
        className="row-action"
        icon={<CheckCircleOutlined aria-hidden />}
        title="Match or dismiss"
        aria-label={`Match or dismiss ${payment.name}, due ${formatDate(payment.date)}`}
        onClick={() => {
          setOpen(true);
        }}
      />
      <SlideIn
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        title={`Overdue: ${payment.name}`}
      >
        <Settle
          payment={payment}
          onDone={() => {
            setOpen(false);
          }}
        />
      </SlideIn>
    </>
  );
}
