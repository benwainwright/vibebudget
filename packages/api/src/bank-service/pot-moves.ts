import { MS_PER_DAY, TRANSFER_CATEGORY_ID, type IsoDate } from '@budget/core';
import { claimEach, type ImportedTransaction } from '../repository/index.ts';

/** How far apart a bill paid from a pot and the move out of the pot that paid it can be. */
export const POT_PAYMENT_DAYS = 3;

/** The import id the app gives the move out of a pot that paid a bill, when the bank doesn't list one. */
export const fromPotId = (billId: string): string => `${billId}:from-pot`;

const daysBetween = (a: IsoDate, b: IsoDate): number => Math.abs(new Date(a).getTime() - new Date(b).getTime()) / MS_PER_DAY;

/** The account that holds a pot, and the pot's name. */
export interface PotAccount {
  accountId: string;
  name: string;
}

export interface PotMovesInput {
  fetched: readonly ImportedTransaction[];
  /** By pot id. */
  pots: ReadonlyMap<string, PotAccount>;
  /** The moves the app has already added, by import id: a bill with one doesn't take a move the bank lists. */
  covered?: ReadonlySet<string>;
  /** The day from which bills with no move listed get one made. */
  billsFrom?: IsoDate;
}

/** A move to or from a pot, as a transfer with the pot's account. */
function asTransfer(move: ImportedTransaction, { accountId, name }: PotAccount): ImportedTransaction {
  const { potTransfer: _, potAccountId: __, ...rest } = move;
  return { ...rest, payee: name, categoryId: TRANSFER_CATEGORY_ID, transferAccountId: accountId, recurringId: null };
}

/** The move out of a pot that paid a bill, which the bank didn't list. */
const moveFor = ({ importId, date, amount, potId }: ImportedTransaction): ImportedTransaction => ({
  importId: fromPotId(importId),
  date,
  amount: -amount,
  payee: '',
  memo: '',
  potId,
});

const paidBy = (bill: ImportedTransaction, move: ImportedTransaction): boolean =>
  move.potId === bill.potId && move.amount === -bill.amount && daysBetween(move.date, bill.date) <= POT_PAYMENT_DAYS;

/**
 * Money moved between the account and its pots, as transfers to and from
 * each pot's account. A bill paid from a pot comes out of the account, so
 * the money first moves there from the pot: when the bank doesn't list that
 * move, the app adds it.
 */
export function potMoves({ fetched, pots, covered = new Set(), billsFrom = '' }: PotMovesInput): ImportedTransaction[] {
  const throughPots = fetched.filter((transaction) => pots.has(transaction.potId as string));
  const moves = throughPots.filter((transaction) => transaction.potTransfer);
  const bills = throughPots.filter((transaction) => !transaction.potTransfer && !covered.has(fromPotId(transaction.importId)));
  const { rest: unpaid } = claimEach(bills, moves, (bill, left) => left.find((move) => paidBy(bill, move)));
  const made = unpaid.filter((bill) => bill.date >= billsFrom).map(moveFor);
  return [...moves, ...made].map((move) => asTransfer(move, pots.get(move.potId as string) as PotAccount));
}
