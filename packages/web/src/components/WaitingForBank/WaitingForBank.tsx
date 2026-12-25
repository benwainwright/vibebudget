import { useAwaiting, useCategories, useAccounts } from '../../queries/use-queries.ts';
import { useState } from 'react';
import { type Transaction, SPLIT_CATEGORY_ID, INCOME_CATEGORY_ID } from '@budget/core';
import { Card, Flex } from 'antd';
import { CardTitle } from '../CardTitle/CardTitle.tsx';
import { Muted } from '../Muted/Muted.tsx';
import { ClockCircleOutlined } from '@ant-design/icons';
import { formatDate, money } from '../../lib/format.ts';
import { Amount } from '../Amount/Amount.tsx';
import { SlideIn } from '../SlideIn/SlideIn.tsx';
import { PairPicker } from './PairPicker/PairPicker.tsx';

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
