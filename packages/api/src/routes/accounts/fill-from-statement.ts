import {
  MS_PER_DAY,
  sum,
  toIsoDate,
  type Minor,
  type StatementFill,
  type StatementRow,
} from '@budget/core';
import type { AppContext } from '#src/routes/context.ts';

const RECENT_DAYS = 14;

type StatementFiller = Pick<AppContext, 'repository' | 'bank' | 'automation' | 'now' | 'today'>;

interface Added {
  added: number;
  addedTotal: Minor;
}

function settledRows(rows: readonly StatementRow[], now: Date): StatementRow[] {
  const recent = toIsoDate(new Date(now.getTime() - RECENT_DAYS * MS_PER_DAY));
  return rows.filter((row) => row.date < recent);
}

interface AddMissingInput {
  statementFiller: StatementFiller;
  accountId: string;
  missing: readonly StatementRow[];
}

async function addMissing({
  statementFiller: { repository, automation },
  accountId,
  missing,
}: AddMissingInput): Promise<Added> {
  const categorised = await automation.forImport(
    accountId,
    missing.map(({ potTransfer: _potTransfer, ...row }) => row),
  );
  const added = new Set(await repository.imports.importNew(accountId, categorised));
  const addedTotal = sum(
    categorised.filter((row) => added.has(row.importId)).map((row) => row.amount),
  );
  return { added: added.size, addedTotal };
}

interface AddPotMovesInput {
  statementFiller: StatementFiller;
  accountId: string;
  moves: readonly StatementRow[];
}

async function addPotMoves({
  statementFiller: { repository, today },
  accountId,
  moves,
}: AddPotMovesInput) {
  const added = await repository.statements.addEarlierPotMoves(accountId, moves);
  const total = sum(moves.map((move) => move.amount));
  if (total !== 0) {
    await repository.statements.adjustStartingBalance({ accountId, by: -total, today: today() });
  }
  return { added, total };
}

interface MatchBankInput {
  statementFiller: StatementFiller;
  accountId: string;
  bankBalance: Minor | null;
}

async function matchBank({
  statementFiller: { repository, today },
  accountId,
  bankBalance,
}: MatchBankInput) {
  const { balance } = await repository.accounts.getAccount(accountId);
  const change = bankBalance === null ? 0 : bankBalance - balance;
  if (change !== 0) {
    await repository.statements.adjustStartingBalance({ accountId, by: change, today: today() });
  }
  return { change, balance: balance + change };
}

interface FillFromStatementInput {
  filler: StatementFiller;
  accountId: string;
  rows: readonly StatementRow[];
  withPotMoves: boolean;
}

export async function fillFromStatement({
  filler,
  accountId,
  rows,
  withPotMoves,
}: FillFromStatementInput): Promise<StatementFill> {
  const { repository, bank, now } = filler;
  await bank.syncAccount(accountId);
  const { bankBalance } = await repository.accounts.getAccount(accountId);
  const { missing, deleted, potMoves } = await repository.statements.missingFromStatement(
    accountId,
    settledRows(rows, now()),
  );
  const added = await addMissing({ statementFiller: filler, accountId, missing });
  const moved = withPotMoves
    ? await addPotMoves({ statementFiller: filler, accountId, moves: potMoves })
    : { added: 0, total: 0 };
  const matched = await matchBank({ statementFiller: filler, accountId, bankBalance });
  return {
    ...added,
    deleted,
    potMovesAdded: moved.added,
    potMoves: withPotMoves ? 0 : potMoves.length,
    startingBalanceChange: matched.change - moved.total,
    balance: matched.balance,
  };
}
