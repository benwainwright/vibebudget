import {
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  isQueryTextMatch,
  listUnderEachName,
  type Automation,
  type Automator,
  type QueryNames,
  type RecurringTransaction,
  type Rule,
} from '@budget/core';
import type { RuledTransaction, TransactionLinks } from '#src/repository/shared.ts';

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
  before: RuledTransaction;
  after: TransactionLinks;
}

const isTheirsToChange = (transaction: RuledTransaction): boolean =>
  transaction.transferAccountId === null &&
  (transaction.categoryId === null ||
    (!transaction.categoryByHand && transaction.categoryId !== SPLIT_CATEGORY_ID && transaction.categoryId !== TRANSFER_CATEGORY_ID));

const findNewPayee = (transaction: RuledTransaction, { payee }: Automation): string | undefined =>
  payee === null || payee === transaction.payee || transaction.categoryId === TRANSFER_CATEGORY_ID ? undefined : payee;

const findNewMemo = (transaction: RuledTransaction, { memo }: Automation): string | undefined =>
  memo === null || transaction.memoByHand || memo === transaction.memo ? undefined : memo;

function changeTo(transaction: RuledTransaction, { automate }: Automator): SavedChange[] {
  const result = automate(transaction);
  const categoryId = isTheirsToChange(transaction) ? (result.categoryId ?? transaction.categoryId) : transaction.categoryId;
  const recurringId = transaction.recurringId ?? result.recurringId;
  const payee = findNewPayee(transaction, result);
  const memo = findNewMemo(transaction, result);
  const isRecategorised = categoryId !== transaction.categoryId;
  if (!isRecategorised && payee === undefined && memo === undefined && recurringId === transaction.recurringId) {
    return [];
  }
  const transferAccountId = isRecategorised ? result.transferAccountId : null;
  return [{ before: transaction, after: { id: transaction.id, categoryId, recurringId, transferAccountId, payee, memo } }];
}

export const findChangesToSaved = (transactions: readonly RuledTransaction[], rulesAndSchedules: Automator): SavedChange[] =>
  transactions.flatMap((transaction) => changeTo(transaction, rulesAndSchedules));

export function countChanges(saved: readonly SavedChange[]): ApplyResult {
  const count = (isCounted: (change: SavedChange) => boolean) => saved.filter((change) => isCounted(change)).length;
  return {
    categorised: count(({ before, after }) => before.categoryId !== after.categoryId),
    linked: count(({ before, after }) => before.recurringId !== after.recurringId),
    renamed: count(({ after }) => after.payee !== undefined),
    memos: count(({ after }) => after.memo !== undefined),
  };
}

function canRecategorise(transaction: RuledTransaction, rule: Rule): boolean {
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
  transactions: readonly RuledTransaction[];
  names: QueryNames;
}

export function findRecategorisedBy({ rule, transactions, names }: RecategorisedByInput): TransactionLinks[] {
  return transactions
    .filter(
      (transaction) =>
        canRecategorise(transaction, rule) &&
        listUnderEachName(transaction).some((item) => isQueryTextMatch({ text: rule.query, item, names })),
    )
    .map(({ id, recurringId }) => ({ id, categoryId: rule.categoryId, recurringId, transferAccountId: rule.transferAccountId }));
}
