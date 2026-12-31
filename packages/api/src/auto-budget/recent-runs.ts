import type { IncomeArrived } from '#src/bank-service/types.ts';
import type { Repository } from '#src/repository/repository.ts';
import { runRecord } from './run-record.ts';
import type { AutoBudgetRunRecord } from './types.ts';

const SHOWN_RUNS = 10;

const INCOME_ATTEMPTS = 3;

export const SEEN_KEY = 'autoBudgetSeen';

export interface RecentRuns {
  runs: AutoBudgetRunRecord[];
  running: boolean;
  unseen: number;
}

const findIncomeNotSharedOut = ({ status, trigger }: AutoBudgetRunRecord): IncomeArrived[] | null =>
  status === 'failed' && trigger.kind === 'income' ? trigger.income : null;

export async function findIncomeToRetry(repository: Repository, now: Date): Promise<IncomeArrived[]> {
  const rows = await repository.autoBudgetRuns.listRecentAutoBudgetRuns(INCOME_ATTEMPTS);
  const attempts = rows.map((row) => findIncomeNotSharedOut(runRecord(row, now)));
  const hasGivenUp = attempts.length === INCOME_ATTEMPTS && attempts.every((income) => income !== null);
  return hasGivenUp ? [] : (attempts[0] ?? []);
}

export async function readRecentRuns(repository: Repository, now: Date): Promise<RecentRuns> {
  const [rows, seen] = await Promise.all([
    repository.autoBudgetRuns.listRecentAutoBudgetRuns(SHOWN_RUNS),
    repository.settings.getSetting<string>(SEEN_KEY),
  ]);
  const runs = rows.map((row) => runRecord(row, now));
  const isUnseen = ({ trigger, startedAt }: AutoBudgetRunRecord) => trigger.kind !== 'manual' && (seen === null || startedAt > seen);
  return { runs, running: runs.some((run) => run.status === 'running'), unseen: runs.filter((run) => isUnseen(run)).length };
}
