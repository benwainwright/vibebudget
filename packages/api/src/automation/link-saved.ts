import {
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  automate,
  matchesQueryText,
  type Automation,
  type PendingTransaction,
  type QueryNames,
  type RecurringTransaction,
  type Rule,
  type Transaction,
} from '@budget/core';
import type { PendingLinks, TransactionLinks } from '../repository/index.ts';

/** What gives transactions their categories, payees and schedules. */
export interface Automations {
  rules: Rule[];
  recurring: RecurringTransaction[];
  names: QueryNames;
}

export interface ApplyResult {
  /** Transactions that were given a category. */
  categorised: number;
  /** Transactions that were linked to a recurring transaction. */
  linked: number;
  /** Transactions whose payee a rule renamed. */
  renamed: number;
  /** Transactions a rule gave a new memo. */
  memos: number;
}

/** A change to a saved transaction, and what it was before. */
export interface SavedChange {
  before: Transaction;
  after: TransactionLinks;
}

/**
 * Whether rules and schedules may change a transaction's category: one with
 * none, or one they gave it. A category you chose yourself stays, as do
 * splits and transfers, which need more than a category to undo.
 */
const theirsToChange = (transaction: Transaction): boolean =>
  // One with another side and a category of its own is money spent by going into a pot.
  transaction.transferAccountId === null &&
  (transaction.categoryId === null ||
    (!transaction.categoryByHand && transaction.categoryId !== SPLIT_CATEGORY_ID && transaction.categoryId !== TRANSFER_CATEGORY_ID));

/** Transfers all have the one payee. */
const newPayee = (transaction: Transaction, { payee }: Automation): string | undefined =>
  transaction.categoryId !== TRANSFER_CATEGORY_ID && payee !== null && payee !== transaction.payee ? payee : undefined;

/** A memo you typed yourself stays. */
const newMemo = (transaction: Transaction, { memo }: Automation): string | undefined =>
  memo !== null && !transaction.memoByHand && memo !== transaction.memo ? memo : undefined;

function changeTo(transaction: Transaction, { rules, recurring, names }: Automations): SavedChange[] {
  const result = automate(transaction, rules, recurring, names);
  const categoryId = theirsToChange(transaction) ? (result.categoryId ?? transaction.categoryId) : transaction.categoryId;
  const recurringId = transaction.recurringId ?? result.recurringId;
  const payee = newPayee(transaction, result);
  const memo = newMemo(transaction, result);
  const isRecategorised = categoryId !== transaction.categoryId;
  if (!isRecategorised && recurringId === transaction.recurringId && payee === undefined && memo === undefined) return [];
  const transferAccountId = isRecategorised ? result.transferAccountId : null;
  return [{ before: transaction, after: { id: transaction.id, categoryId, recurringId, transferAccountId, payee, memo } }];
}

/** What rules and schedules change about transactions already saved. */
export const changesToSaved = (transactions: readonly Transaction[], automations: Automations): SavedChange[] =>
  transactions.flatMap((transaction) => changeTo(transaction, automations));

/** What rules and schedules change about pending payments you haven't chosen a category for, so a new rule shows on them before they settle. */
export function changesToPending(payments: readonly PendingTransaction[], { rules, recurring, names }: Automations): PendingLinks[] {
  return payments
    .filter((payment) => !payment.chosen)
    .flatMap((payment) => {
      const { categoryId, recurringId, transferAccountId } = automate(payment, rules, recurring, names);
      if (categoryId === null || categoryId === payment.categoryId) return [];
      const { accountId, importId } = payment;
      return [{ accountId, importId, categoryId, recurringId: payment.recurringId ?? recurringId, transferAccountId }];
    });
}

export function countChanges(saved: readonly SavedChange[], pending: readonly PendingLinks[]): ApplyResult {
  const count = (isCounted: (change: SavedChange) => boolean) => saved.filter(isCounted).length;
  return {
    categorised: count(({ before, after }) => before.categoryId !== after.categoryId) + pending.length,
    linked: count(({ before, after }) => before.recurringId !== after.recurringId),
    renamed: count(({ after }) => after.payee !== undefined),
    memos: count(({ after }) => after.memo !== undefined),
  };
}

/** Whether a rule can replace a transaction's category, even one a schedule or an earlier rule gave it. */
function canRecategorise(transaction: Transaction, rule: Rule): boolean {
  return (
    transaction.categoryId !== null &&
    !transaction.categoryByHand &&
    transaction.categoryId !== rule.categoryId &&
    transaction.categoryId !== SPLIT_CATEGORY_ID &&
    transaction.transferAccountId === null &&
    // It can't be a transfer to the account it's in.
    transaction.accountId !== rule.transferAccountId
  );
}

/** Gives every saved transaction a rule matches the rule's category, leaving those it can't. */
export function recategorisedBy(rule: Rule, transactions: readonly Transaction[], names: QueryNames): TransactionLinks[] {
  return transactions
    .filter((transaction) => canRecategorise(transaction, rule) && matchesQueryText(rule.query, transaction, names))
    .map(({ id, recurringId }) => ({ id, categoryId: rule.categoryId, recurringId, transferAccountId: rule.transferAccountId }));
}
