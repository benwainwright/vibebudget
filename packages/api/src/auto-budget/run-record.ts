import { describeOverspent, MS_PER_MINUTE, sum } from '@budget/core';
import type { PotSyncResult } from '#src/pot-sync/types.ts';
import type { AutoBudgetOutcome, AutoBudgetRunRecord, AutoBudgetTrigger } from './types.ts';

const RUN_TIMEOUT_MINUTES = 5;
export const RUN_TIMEOUT_MS = RUN_TIMEOUT_MINUTES * MS_PER_MINUTE;

export function findPotMoves(result: PotSyncResult | { error: string }): AutoBudgetOutcome['pots'] {
  if ('error' in result) {
    return { moves: [], error: result.error };
  }
  if (!result.live) {
    return null;
  }
  if (result.busy === true) {
    return { moves: [], error: 'Another pot sync was still moving money' };
  }
  const overspent = result.plan?.overspent ?? [];
  if (overspent.length > 0) {
    return { moves: [], error: describeOverspent(overspent) };
  }
  const name = (potId: string) => result.plan?.pots.find((pot) => pot.potId === potId)?.name ?? 'A pot';
  return { moves: result.made.map((made) => ({ name: name(made.potId), amount: made.amount, error: made.error })), error: null };
}

export interface SavedRun {
  id: string;
  trigger: AutoBudgetTrigger;
  startedAt: string;
  finishedAt: string | null;
  outcome: AutoBudgetOutcome | null;
  error: string | null;
}

const toIsoTime = (time: string) => new Date(time).toISOString();

function hasStopped({ startedAt, finishedAt }: SavedRun, now: Date): boolean {
  return finishedAt === null && now.getTime() - new Date(startedAt).getTime() > RUN_TIMEOUT_MS;
}

function getStatusOf(run: SavedRun, now: Date): AutoBudgetRunRecord['status'] {
  if (hasStopped(run, now) || run.error !== null) {
    return 'failed';
  }
  return run.finishedAt === null ? 'running' : 'done';
}

function isPuttingBack({ reason }: AutoBudgetOutcome['steps'][number]): boolean {
  return (reason.kind === 'target' && reason.had < 0) || (reason.kind === 'overspend' && reason.ahead === true);
}

function withoutCountingTwice(outcome: AutoBudgetOutcome): AutoBudgetOutcome {
  if (outcome.putBack !== undefined) {
    return outcome;
  }
  const putBack = sum(outcome.steps.filter((step) => isPuttingBack(step)).map(({ amount }) => amount));
  return { ...outcome, putBack, available: outcome.available - putBack, assigned: outcome.assigned - putBack };
}

export function runRecord(run: SavedRun, now: Date): AutoBudgetRunRecord {
  return {
    id: run.id,
    trigger: run.trigger,
    status: getStatusOf(run, now),
    startedAt: toIsoTime(run.startedAt),
    finishedAt: run.finishedAt === null ? null : toIsoTime(run.finishedAt),
    outcome: run.outcome && withoutCountingTwice(run.outcome),
    error: hasStopped(run, now) ? 'It stopped before it finished' : run.error,
  };
}
