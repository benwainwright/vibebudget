import { MS_PER_MINUTE } from '@budget/core';
import type { PotSyncResult } from '../pot-sync/index.ts';
import type { AutoBudgetOutcome, AutoBudgetRunRecord, AutoBudgetTrigger } from './types.ts';

const RUN_TIMEOUT_MINUTES = 5;
/** A run that hasn't finished after this long has stopped: the function running it timed out. */
export const RUN_TIMEOUT_MS = RUN_TIMEOUT_MINUTES * MS_PER_MINUTE;

/** What the pot sync did, naming the pots money moved between. */
export function potMoves(result: PotSyncResult | { error: string }): AutoBudgetOutcome['pots'] {
  if ('error' in result) return { moves: [], error: result.error };
  if (!result.live) return null;
  if (result.busy) return { moves: [], error: 'Another pot sync was still moving money' };
  const name = (potId: string) => result.plan?.pots.find((pot) => pot.potId === potId)?.name ?? 'A pot';
  return { moves: result.made.map((made) => ({ name: name(made.potId), amount: made.amount, error: made.error })), error: null };
}

/** A run as the database keeps it. */
export interface SavedRun {
  id: string;
  trigger: unknown;
  startedAt: string;
  finishedAt: string | null;
  outcome: unknown;
  error: string | null;
}

const isoTime = (time: string) => new Date(time).toISOString();

function hasStopped({ startedAt, finishedAt }: SavedRun, now: Date): boolean {
  return finishedAt === null && now.getTime() - new Date(startedAt).getTime() > RUN_TIMEOUT_MS;
}

function statusOf(run: SavedRun, now: Date): AutoBudgetRunRecord['status'] {
  if (hasStopped(run, now) || run.error !== null) return 'failed';
  return run.finishedAt === null ? 'running' : 'done';
}

/** A saved run as the app shows it: one that never finished has stopped, once it's had long enough. */
export function runRecord(run: SavedRun, now: Date): AutoBudgetRunRecord {
  return {
    id: run.id,
    trigger: run.trigger as AutoBudgetTrigger,
    status: statusOf(run, now),
    startedAt: isoTime(run.startedAt),
    finishedAt: run.finishedAt === null ? null : isoTime(run.finishedAt),
    outcome: run.outcome as AutoBudgetOutcome | null,
    error: hasStopped(run, now) ? 'It stopped before it finished' : run.error,
  };
}
