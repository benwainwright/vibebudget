import type { Repository } from '#src/repository/repository.ts';
import { runRecord } from './run-record.ts';
import type { AutoBudgetRunRecord } from './types.ts';

const SHOWN_RUNS = 10;

export const SEEN_KEY = 'autoBudgetSeen';

export interface RecentRuns {
  runs: AutoBudgetRunRecord[];
  running: boolean;
  unseen: number;
}

export async function recentRuns(repository: Repository, now: Date): Promise<RecentRuns> {
  const [rows, seen] = await Promise.all([
    repository.autoBudgetRuns.recentAutoBudgetRuns(SHOWN_RUNS),
    repository.settings.getSetting<string>(SEEN_KEY),
  ]);
  const runs = rows.map((row) => runRecord(row, now));
  const isUnseen = ({ trigger, startedAt }: AutoBudgetRunRecord) =>
    trigger.kind !== 'manual' && (seen === null || startedAt > seen);
  return {
    runs,
    running: runs.some((run) => run.status === 'running'),
    unseen: runs.filter((run) => isUnseen(run)).length,
  };
}
