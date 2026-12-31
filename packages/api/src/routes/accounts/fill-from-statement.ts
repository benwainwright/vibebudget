import { MS_PER_DAY, sum, toIsoDate, type Minor, type StatementFill, type StatementRow } from '@budget/core';
import type { Access } from '#src/data/with-data.ts';
import type { AppContext } from '#src/routes/context.ts';

const RECENT_DAYS = 14;

export const FILL_STORES = ['accounts', 'imports', 'statements'] as const;

type StatementFiller = Pick<AppContext, 'bank' | 'automation' | 'readNow' | 'readToday'> & {
  data: Access<never, (typeof FILL_STORES)[number]>;
};

interface Added {
  added: number;
  addedTotal: Minor;
}

function keepSettledRows(rows: readonly StatementRow[], now: Date): StatementRow[] {
  const recent = toIsoDate(new Date(now.getTime() - RECENT_DAYS * MS_PER_DAY));
  return rows.filter((row) => row.date < recent);
}

interface AddMissingInput {
  statementFiller: StatementFiller;
  accountId: string;
  missing: readonly StatementRow[];
}

async function addMissing({ statementFiller: { data, automation }, accountId, missing }: AddMissingInput): Promise<Added> {
  const categorised = await automation.prepareForImport(
    accountId,
    missing.map(({ potTransfer: _potTransfer, ...row }) => row),
  );
  const added = new Set(await data.imports.importNew(accountId, categorised));
  const addedTotal = sum(categorised.filter((row) => added.has(row.importId)).map((row) => row.amount));
  return { added: added.size, addedTotal };
}

interface AddPotMovesInput {
  statementFiller: StatementFiller;
  accountId: string;
  moves: readonly StatementRow[];
}

async function addPotMoves({ statementFiller: { data, readToday }, accountId, moves }: AddPotMovesInput) {
  const added = await data.statements.addEarlierPotMoves(accountId, moves);
  const total = sum(moves.map((move) => move.amount));
  if (total !== 0) {
    await data.statements.adjustStartingBalance({ accountId, by: -total, today: readToday() });
  }
  return { added, total };
}

interface MatchBankInput {
  statementFiller: StatementFiller;
  accountId: string;
  bankBalance: Minor | null;
}

async function matchBank({ statementFiller: { data, readToday }, accountId, bankBalance }: MatchBankInput) {
  const { balance } = await data.accounts.getAccount(accountId);
  const change = bankBalance === null ? 0 : bankBalance - balance;
  if (change !== 0) {
    await data.statements.adjustStartingBalance({ accountId, by: change, today: readToday() });
  }
  return { change, balance: balance + change };
}

interface FillFromStatementInput {
  filler: StatementFiller;
  accountId: string;
  rows: readonly StatementRow[];
  withPotMoves: boolean;
}

export async function fillFromStatement({ filler, accountId, rows, withPotMoves }: FillFromStatementInput): Promise<StatementFill> {
  const { data, bank, readNow } = filler;
  await bank.syncAccount(accountId);
  const { bankBalance } = await data.accounts.getAccount(accountId);
  const { missing, deleted, potMoves } = await data.statements.selectMissingFromStatement(accountId, keepSettledRows(rows, readNow()));
  const added = await addMissing({ statementFiller: filler, accountId, missing });
  const moved = withPotMoves ? await addPotMoves({ statementFiller: filler, accountId, moves: potMoves }) : { added: 0, total: 0 };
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
