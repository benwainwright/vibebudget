import { INCOME_CATEGORY_ID, originalPayee, SPLIT_CATEGORY_ID, type PendingTransaction, type Transaction } from '@budget/core';
import { ClockCircleOutlined } from '@ant-design/icons';
import type { QueryClient } from '@tanstack/react-query';
import { Button, Card, Flex, Popconfirm, Spin, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { client, unwrap } from '../api.ts';
import { formatDate, money } from '../format.ts';
import { notifySuccess } from '../notify.ts';
import { HAND_ENTRY_AFFECTS } from '../pages/AddTransactionPage.tsx';
import { useAccounts, useAwaiting, useCategories, useOptimistic, usePairOptions, usePendingPairOptions } from '../queries.ts';
import { Amount, CardTitle, Muted } from '../ui.tsx';
import { SlideIn, usePanelState } from './SlideIn.tsx';

/** Changes the list of waiting transactions on screen straight away. */
const drop = (id: string) => (queryClient: QueryClient) =>
  queryClient.setQueryData<Transaction[]>(['awaiting'], (list) => list?.filter((transaction) => transaction.id !== id));

/** The bank's transactions a typed-in one could be, to pick from. */
function PairPicker({ typed, onDone }: { typed: Transaction; onDone: () => void }) {
  const navigate = useNavigate();
  const panel = usePanelState();
  const options = usePairOptions(typed.id);
  const pending = usePendingPairOptions(typed.id);
  const accounts = useAccounts();
  const accountName = (id: string) => accounts.data?.find((account) => account.id === id)?.name ?? '';
  const pair = useOptimistic({
    mutationFn: async (bankTransactionId: string) => {
      const paired = await unwrap(client.transactions[':id'].pair.$post({ param: { id: typed.id }, json: { bankTransactionId } }));
      // Here, as the list it was picked from has closed by now.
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
    // A split whose parts would stop adding up goes back to the form to change them first.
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
              // A split's parts must add up to the bank's amount, which may still change.
              const differs = typed.categoryId === SPLIT_CATEGORY_ID && payment.amount !== typed.amount;
              return (
                <button
                  key={`${payment.accountId} ${payment.importId}`}
                  type="button"
                  role="listitem"
                  className="picker-option"
                  disabled={differs}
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
                      {differs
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

/**
 * Transactions typed in by hand, waiting on the home page until the bank's
 * pairs with them. Tap one to pair it yourself.
 */
export function WaitingForBank() {
  const awaiting = useAwaiting();
  const categories = useCategories();
  const accounts = useAccounts();
  const [openId, setOpenId] = useState<string | null>(null);
  const list = awaiting.data ?? [];
  const open = list.find((transaction) => transaction.id === openId);
  if (list.length === 0 && !open) return null;

  const categoryName = (transaction: Transaction) =>
    transaction.categoryId === SPLIT_CATEGORY_ID
      ? 'Split'
      : transaction.categoryId === INCOME_CATEGORY_ID
        ? 'Ready to Assign'
        : (categories.data?.categories.find((category) => category.id === transaction.categoryId)?.name ?? 'No category');
  const accountName = (id: string) => accounts.data?.find((account) => account.id === id)?.name ?? '';

  return (
    <Card
      title={<CardTitle>Waiting for the bank</CardTitle>}
      extra={<Muted small>Tap one to pair it yourself</Muted>}
      data-testid="waiting-for-bank"
    >
      <div role="list" aria-label="Waiting for the bank">
        {list.map((transaction) => (
          <button
            key={transaction.id}
            type="button"
            role="listitem"
            className="picker-option"
            onClick={() => {
              setOpenId(transaction.id);
            }}
            data-testid={`waiting-${transaction.payee}`}
          >
            <Flex gap={10} align="center">
              <ClockCircleOutlined aria-hidden style={{ color: '#fa8c16' }} />
              <Flex vertical gap={0}>
                <span>{transaction.payee}</span>
                <Muted small>
                  {categoryName(transaction)} · {formatDate(transaction.date)} · {accountName(transaction.accountId)}
                </Muted>
              </Flex>
            </Flex>
            <Amount value={transaction.amount} />
          </button>
        ))}
      </div>
      <SlideIn
        open={open !== undefined}
        onClose={() => {
          setOpenId(null);
        }}
        title={open ? `Pair “${open.payee}”, ${money(Math.abs(open.amount))}` : ''}
      >
        {open && (
          <PairPicker
            typed={open}
            onDone={() => {
              setOpenId(null);
            }}
          />
        )}
      </SlideIn>
    </Card>
  );
}
