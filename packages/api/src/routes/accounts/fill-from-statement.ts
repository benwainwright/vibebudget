import { MS_PER_DAY, sum, toIsoDate, type Minor, type StatementFill, type StatementRow } from '@budget/core';
import type { AppContext } from '../context.ts';

/** Days at the end of an export left to the bank feed, as long as card payments can stay pending. */
const RECENT_DAYS = 14;

type StatementFiller = Pick<AppContext, 'repository' | 'bank' | 'automation' | 'now'>;

/** What was added from an export, and what those transactions come to. */
interface Added {
  added: number;
  addedTotal: Minor;
}

/**
 * Leaves out the last fortnight, which is the bank feed's: a payment from
 * then may still be pending, which the bank's balance doesn't count until it settles.
 */
function settledRows(rows: readonly StatementRow[], now: Date): StatementRow[] {
  const recent = toIsoDate(new Date(now.getTime() - RECENT_DAYS * MS_PER_DAY));
  return rows.filter((row) => row.date < recent);
}

async function addMissing(
  { repository, automation }: StatementFiller,
  accountId: string,
  missing: readonly StatementRow[],
): Promise<Added> {
  const categorised = await automation.forImport(
    accountId,
    missing.map(({ potTransfer: _, ...row }) => row),
  );
  const added = new Set(await repository.imports.importNew(accountId, categorised));
  const addedTotal = sum(categorised.filter((row) => added.has(row.importId)).map((row) => row.amount));
  return { added: added.size, addedTotal };
}

/** Adds moves to and from pots the app doesn't have. They were in the starting balance, which their account's own now holds instead. */
async function addPotMoves({ repository, now }: StatementFiller, accountId: string, moves: readonly StatementRow[]) {
  const added = await repository.statements.addEarlierPotMoves(accountId, moves);
  const total = sum(moves.map((move) => move.amount));
  if (total !== 0) await repository.statements.adjustStartingBalance(accountId, -total, toIsoDate(now()));
  return { added, total };
}

/** Moves the starting balance so the account's balance is the bank's. Returns how far it moved, and the balance now. */
async function matchBank({ repository, now }: StatementFiller, accountId: string, bankBalance: Minor | null) {
  const { balance } = await repository.accounts.getAccount(accountId);
  const change = bankBalance === null ? 0 : bankBalance - balance;
  if (change !== 0) await repository.statements.adjustStartingBalance(accountId, change, toIsoDate(now()));
  return { change, balance: balance + change };
}

/**
 * Adds what's in a bank's export of the account and not in the app, with
 * rules and payee memory choosing categories as for a sync, then moves the
 * starting balance so the balance matches the bank's, from a sync first:
 * the export's history was in that balance all along. Ones you deleted
 * are left out, and so are moves to and from pots the app doesn't have
 * unless `withPotMoves`, and so is the last fortnight, which syncing brings in.
 */
export async function fillFromStatement(
  filler: StatementFiller,
  accountId: string,
  rows: readonly StatementRow[],
  withPotMoves: boolean,
): Promise<StatementFill> {
  const { repository, bank, now } = filler;
  // Synced first, so the bank's balance it matches is today's, and so is the ledger's.
  await bank.syncAccount(accountId);
  const { bankBalance } = await repository.accounts.getAccount(accountId);
  const { missing, deleted, potMoves } = await repository.statements.missingFromStatement(accountId, settledRows(rows, now()));
  const added = await addMissing(filler, accountId, missing);
  const moved = withPotMoves ? await addPotMoves(filler, accountId, potMoves) : { added: 0, total: 0 };
  const matched = await matchBank(filler, accountId, bankBalance);
  return {
    ...added,
    deleted,
    potMovesAdded: moved.added,
    potMoves: withPotMoves ? 0 : potMoves.length,
    startingBalanceChange: matched.change - moved.total,
    balance: matched.balance,
  };
}
