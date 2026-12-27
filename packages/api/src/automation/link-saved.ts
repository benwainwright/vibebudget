import {
  required,
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  automate,
  isQueryTextMatch,
  underEachName,
  type Automation,
  type PendingTransaction,
  type QueryNames,
  type RecurringTransaction,
  type Rule,
  type Transaction,
} from '@budget/core';
import type { PendingLinks, TransactionLinks } from '#src/repository/shared.ts';

export interface Automations {
  rules: Rule[];
  recurring: RecurringTransaction[];
  names: QueryNames;
}

export interface ApplyResult {
  categorised: number;
  linked: number;
  renamed: number;
  memos: number;
}

export interface SavedChange {
  before: Transaction;
  after: TransactionLinks;
}

const isTheirsToChange = (transaction: Transaction): boolean =>
  transaction.transferAccountId === null &&
  (transaction.categoryId === null ||
    (!transaction.categoryByHand &&
      transaction.categoryId !== SPLIT_CATEGORY_ID &&
      transaction.categoryId !== TRANSFER_CATEGORY_ID));

const newPayee = (transaction: Transaction, { payee }: Automation): string | undefined =>
  payee === null || payee === transaction.payee || transaction.categoryId === TRANSFER_CATEGORY_ID
    ? undefined
    : payee;

const newMemo = (transaction: Transaction, { memo }: Automation): string | undefined =>
  memo === null || transaction.memoByHand || memo === transaction.memo ? undefined : memo;

function changeTo(
  transaction: Transaction,
  { rules, recurring, names }: Automations,
): SavedChange[] {
  const result = automate({ transaction, rules, recurring, names });
  const categoryId = isTheirsToChange(transaction)
    ? (result.categoryId ?? transaction.categoryId)
    : transaction.categoryId;
  const recurringId = transaction.recurringId ?? result.recurringId;
  const payee = newPayee(transaction, result);
  const memo = newMemo(transaction, result);
  const isRecategorised = categoryId !== transaction.categoryId;
  if (
    !isRecategorised &&
    payee === undefined &&
    memo === undefined &&
    recurringId === transaction.recurringId
  ) {
    return [];
  }
  const transferAccountId = isRecategorised ? result.transferAccountId : null;
  return [
    {
      before: transaction,
      after: { id: transaction.id, categoryId, recurringId, transferAccountId, payee, memo },
    },
  ];
}

export const changesToSaved = (
  transactions: readonly Transaction[],
  automations: Automations,
): SavedChange[] => transactions.flatMap((transaction) => changeTo(transaction, automations));

export function changesToPending(
  payments: readonly PendingTransaction[],
  { rules, recurring, names }: Automations,
): PendingLinks[] {
  const suggested = payments
    .filter((payment) => !payment.chosen)
    .map((payment) => ({
      payment,
      result: automate({ transaction: payment, rules, recurring, names }),
    }));
  return suggested
    .filter(
      ({ payment, result }) =>
        result.categoryId !== null && result.categoryId !== payment.categoryId,
    )
    .map(({ payment: { accountId, importId, recurringId }, result }) => ({
      accountId,
      importId,
      categoryId: required(result.categoryId),
      recurringId: recurringId ?? result.recurringId,
      transferAccountId: result.transferAccountId,
    }));
}

export function countChanges(
  saved: readonly SavedChange[],
  pending: readonly PendingLinks[],
): ApplyResult {
  const count = (isCounted: (change: SavedChange) => boolean) =>
    saved.filter((change) => isCounted(change)).length;
  return {
    categorised:
      count(({ before, after }) => before.categoryId !== after.categoryId) + pending.length,
    linked: count(({ before, after }) => before.recurringId !== after.recurringId),
    renamed: count(({ after }) => after.payee !== undefined),
    memos: count(({ after }) => after.memo !== undefined),
  };
}

function canRecategorise(transaction: Transaction, rule: Rule): boolean {
  return (
    transaction.categoryId !== null &&
    !transaction.categoryByHand &&
    transaction.categoryId !== rule.categoryId &&
    transaction.categoryId !== SPLIT_CATEGORY_ID &&
    transaction.transferAccountId === null &&
    transaction.accountId !== rule.transferAccountId
  );
}

interface RecategorisedByInput {
  rule: Rule;
  transactions: readonly Transaction[];
  names: QueryNames;
}

export function recategorisedBy({
  rule,
  transactions,
  names,
}: RecategorisedByInput): TransactionLinks[] {
  return transactions
    .filter(
      (transaction) =>
        canRecategorise(transaction, rule) &&
        underEachName(transaction).some((item) =>
          isQueryTextMatch({ text: rule.query, item, names }),
        ),
    )
    .map(({ id, recurringId }) => ({
      id,
      categoryId: rule.categoryId,
      recurringId,
      transferAccountId: rule.transferAccountId,
    }));
}
