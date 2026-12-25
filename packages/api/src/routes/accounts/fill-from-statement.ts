import { MS_PER_DAY, sum, toIsoDate, type Minor, type StatementFill, type StatementRow } from '@budget/core';
import type { AppContext } from '../context.ts';

const RECENT_DAYS = 14;

type StatementFiller = Pick<AppContext, 'repository' | 'bank' | 'automation' | 'now'>;

interface Added {
  added: number;
  addedTotal: Minor;
}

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

async function addPotMoves({ repository, now }: StatementFiller, accountId: string, moves: readonly StatementRow[]) {
  const added = await repository.statements.addEarlierPotMoves(accountId, moves);
  const total = sum(moves.map((move) => move.amount));
  if (total !== 0) await repository.statements.adjustStartingBalance(accountId, -total, toIsoDate(now()));
  return { added, total };
}

async function matchBank({ repository, now }: StatementFiller, accountId: string, bankBalance: Minor | null) {
  const { balance } = await repository.accounts.getAccount(accountId);
  const change = bankBalance === null ? 0 : bankBalance - balance;
  if (change !== 0) await repository.statements.adjustStartingBalance(accountId, change, toIsoDate(now()));
  return { change, balance: balance + change };
}

export async function fillFromStatement(
  filler: StatementFiller,
  accountId: string,
  rows: readonly StatementRow[],
  withPotMoves: boolean,
): Promise<StatementFill> {
  const { repository, bank, now } = filler;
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
