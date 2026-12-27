import { required, MS_PER_DAY, TRANSFER_CATEGORY_ID, type IsoDate, hasText } from '@budget/core';
import { claimEach } from '#src/repository/claim-each.ts';
import type { ImportedTransaction } from '#src/repository/shared.ts';

export const POT_PAYMENT_DAYS = 3;

export const fromPotId = (billId: string): string => `${billId}:from-pot`;

const daysBetween = (first: IsoDate, second: IsoDate): number =>
  Math.abs(new Date(first).getTime() - new Date(second).getTime()) / MS_PER_DAY;

export interface PotAccount {
  accountId: string;
  name: string;
}

export interface PotMovesInput {
  fetched: readonly ImportedTransaction[];
  pots: ReadonlyMap<string, PotAccount>;
  covered?: ReadonlySet<string>;
  billsFrom?: IsoDate;
}

function asTransfer(
  { potTransfer: _potTransfer, potAccountId: _potAccountId, ...move }: ImportedTransaction,
  { accountId, name }: PotAccount,
): ImportedTransaction {
  return {
    ...move,
    payee: name,
    categoryId: TRANSFER_CATEGORY_ID,
    transferAccountId: accountId,
    recurringId: null,
  };
}

const moveFor = ({ importId, date, amount, potId }: ImportedTransaction): ImportedTransaction => ({
  importId: fromPotId(importId),
  date,
  amount: -amount,
  payee: '',
  memo: '',
  potId,
});

const isPaidBy = (bill: ImportedTransaction, move: ImportedTransaction): boolean =>
  move.potId === bill.potId &&
  move.amount === -bill.amount &&
  daysBetween(move.date, bill.date) <= POT_PAYMENT_DAYS;

export function potMoves({
  fetched,
  pots,
  covered = new Set(),
  billsFrom = '',
}: PotMovesInput): ImportedTransaction[] {
  const throughPots = fetched.filter(({ potId }) => hasText(potId) && pots.has(potId));
  const moves = throughPots.filter((transaction) => transaction.potTransfer === true);
  const bills = throughPots.filter(
    (transaction) =>
      transaction.potTransfer !== true && !covered.has(fromPotId(transaction.importId)),
  );
  const { rest: unpaid } = claimEach({
    arrived: bills,
    waiting: moves,
    findMatch: (bill, left) => left.find((move) => isPaidBy(bill, move)),
  });
  const made = unpaid.filter((bill) => bill.date >= billsFrom).map((item) => moveFor(item));
  return [...moves, ...made].map((move) => {
    const potId = required(move.potId);
    return asTransfer(move, required(pots.get(potId)));
  });
}
