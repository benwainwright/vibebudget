import type { QueryClient } from '@tanstack/react-query';
import { type Transaction, type PendingTransaction, SPLIT_CATEGORY_ID, originalPayee } from '@budget/core';
import { useNavigate } from 'react-router';
import { usePanelState } from '../../SlideIn/usePanelRoute.ts';
import { usePairOptions, usePendingPairOptions, useAccounts } from '../../../queries/use-queries.ts';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { notifySuccess } from '../../../notify/notify.ts';
import { HAND_ENTRY_AFFECTS } from '../../../pages/AddTransactionPage/hand-entry-affects.ts';
import { Flex, Typography, Tag, Spin, Button, Popconfirm } from 'antd';
import { Amount } from '../../Amount/Amount.tsx';
import { formatDate } from '../../../lib/format.ts';
import { Muted } from '../../Muted/Muted.tsx';

const drop = (id: string) => (queryClient: QueryClient) =>
  queryClient.setQueryData<Transaction[]>(['awaiting'], (list) => list?.filter((transaction) => transaction.id !== id));

export function PairPicker({ typed, onDone }: { typed: Transaction; onDone: () => void }) {
  const navigate = useNavigate();
  const panel = usePanelState();
  const options = usePairOptions(typed.id);
  const pending = usePendingPairOptions(typed.id);
  const accounts = useAccounts();
  const accountName = (id: string) => accounts.data?.find((account) => account.id === id)?.name ?? '';
  const pair = useOptimistic({
    mutationFn: async (bankTransactionId: string) => {
      const paired = await unwrap(client.transactions[':id'].pair.$post({ param: { id: typed.id }, json: { bankTransactionId } }));
      notifySuccess('Paired with the bank’s transaction');
      return paired;
    },
    affects: HAND_ENTRY_AFFECTS,
    update: drop(typed.id),
  });
  const pairPending = useOptimistic({
    mutationFn: async (payment: PendingTransaction) => {
      const paired = await unwrap(
        client.transactions[':id']['pair-pending'].$post({
          param: { id: typed.id },
          json: { accountId: payment.accountId, importId: payment.importId },
        }),
      );
      notifySuccess('Paired with the pending payment. It counts once the payment settles.');
      return paired;
    },
    affects: HAND_ENTRY_AFFECTS,
    update: drop(typed.id),
  });
  const keep = useOptimistic({
    mutationFn: () => unwrap(client.transactions[':id'].keep.$post({ param: { id: typed.id } })),
    affects: HAND_ENTRY_AFFECTS,
    update: drop(typed.id),
  });
  const remove = useOptimistic({
    mutationFn: () => unwrap(client.transactions[':id'].$delete({ param: { id: typed.id } })),
    affects: HAND_ENTRY_AFFECTS,
    update: drop(typed.id),
  });

  const choose = (bank: Transaction) => {
    onDone();
    if (typed.categoryId === SPLIT_CATEGORY_ID && bank.amount !== typed.amount) {
      navigate(`/add?pair=${typed.id}&with=${bank.id}`, { state: panel });
      return;
    }
    pair.mutate(bank.id);
  };

  return (
    <Flex vertical gap={16}>
      <Flex vertical gap={2}>
        <Typography.Text>
          You typed in <Amount value={typed.amount} /> to {typed.payee} on {formatDate(typed.date)}.
        </Typography.Text>
        <Muted small>Which of the bank’s transactions is it? The bank’s amount and date will be kept, with your payee and category.</Muted>
      </Flex>
      {pending.data && pending.data.length > 0 && (
        <Flex vertical gap={4}>
          <Typography.Text strong>Not settled yet</Typography.Text>
          <div role="list" aria-label="The bank’s pending payments">
            {pending.data.map((payment) => {
              const isDiffers = typed.categoryId === SPLIT_CATEGORY_ID && payment.amount !== typed.amount;
              return (
                <button
                  key={`${payment.accountId} ${payment.importId}`}
                  type="button"
                  role="listitem"
                  className="picker-option"
                  disabled={isDiffers}
                  onClick={() => {
                    onDone();
                    pairPending.mutate(payment);
                  }}
                  data-testid={`pending-option-${originalPayee(payment)}`}
                >
                  <Flex vertical gap={0}>
                    <span>
                      {originalPayee(payment)} <Tag>Pending</Tag>
                    </span>
                    <Muted small>
                      {isDiffers
                        ? 'A different amount: pair the split once it settles'
                        : `${formatDate(payment.date)} · ${accountName(payment.accountId)}`}
                    </Muted>
                  </Flex>
                  <Amount value={payment.amount} />
                </button>
              );
            })}
          </div>
        </Flex>
      )}
      {options.isPending && (
        <Flex justify="center">
          <Spin size="small" />
        </Flex>
      )}
      {options.data?.length === 0 && !pending.data?.length && (
        <Muted>
          None of the bank’s transactions from two weeks either side could be it yet. It pairs by itself when the bank’s arrives.
        </Muted>
      )}
      {options.data && options.data.length > 0 && (
        <div role="list" aria-label="The bank’s transactions">
          {options.data.map((bank) => (
            <button
              key={bank.id}
              type="button"
              role="listitem"
              className="picker-option"
              onClick={() => {
                choose(bank);
              }}
              data-testid={`option-${bank.payee}`}
            >
              <Flex vertical gap={0}>
                <span>{bank.payee}</span>
                <Muted small>
                  {formatDate(bank.date)} · {accountName(bank.accountId)}
                </Muted>
              </Flex>
              <Amount value={bank.amount} />
            </button>
          ))}
        </div>
      )}
      <Flex gap={8} wrap>
        <Button
          onClick={() => {
            onDone();
            keep.mutate(undefined);
          }}
        >
          Not from the bank
        </Button>
        <Popconfirm
          title="Delete this transaction?"
          okText="Delete"
          okButtonProps={{ danger: true }}
          onConfirm={() => {
            onDone();
            remove.mutate(undefined);
          }}
        >
          <Button danger>Delete</Button>
        </Popconfirm>
      </Flex>
    </Flex>
  );
}
