import {
  definedOnly,
  isPending,
  recentKey,
  type PendingTransaction,
  type RecentTransaction,
  type Transaction,
} from '@budget/core';
import { isSamePayment } from './pending.ts';

const settledFrom = (payment: PendingTransaction): Transaction => ({
  id: recentKey(payment),
  accountId: payment.accountId,
  date: payment.date,
  amount: payment.amount,
  payee: payment.payee,
  ...definedOnly({ originalPayee: payment.originalPayee }),
  memo: payment.memo,
  memoByHand: false,
  note: '',
  tags: [],
  categoryId: payment.categoryId,
  categoryByHand: payment.chosen,
  source: 'bank',
  recurringId: payment.recurringId,
  splits: [],
  transferAccountId: payment.transferAccountId,
});

export const isSettling = (item: RecentTransaction) =>
  !isPending(item) && item.id.startsWith('pending:');

const latestWithPendingFirst = (first: RecentTransaction, second: RecentTransaction) =>
  first.date === second.date
    ? Number(isPending(second)) - Number(isPending(first))
    : second.date.localeCompare(first.date);

export const withSettled = (recent: readonly RecentTransaction[], settled: PendingTransaction) =>
  recent
    .map((item) => (isPending(item) && isSamePayment(item, settled) ? settledFrom(item) : item))
    .toSorted(latestWithPendingFirst);
