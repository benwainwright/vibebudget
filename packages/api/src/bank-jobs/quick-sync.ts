import { hasText, messageOf } from '@budget/core';
import { QUIET_MS, RETRY_MS } from '#src/bank-watch/timing.ts';
import type { BankWatch, Seen } from '#src/bank-watch/bank-watch.ts';
import type { LinkedAccount } from '#src/repository/shared.ts';
import type { SyncResult } from '#src/bank-service/types.ts';
import { ReconnectRequiredError } from '#src/errors.ts';
import { withLock } from '#src/lock.ts';
import { logEvent } from '#src/log.ts';
import type { JobContext } from './context.ts';

const QUICK_SYNC_KEY = 'quickSyncLock';
const QUICK_SYNC_LOCK = { holdMs: 120_000, waitMs: 0, pollMs: 0 };

type Glance = { seen: Seen } | { seen: null; waitMs: number };

interface GlanceInput {
  jobContext: JobContext;
  accounts: readonly LinkedAccount[];
  watch: BankWatch;
}

async function glance({ jobContext: { bank }, accounts, watch }: GlanceInput): Promise<Glance> {
  try {
    return { seen: await watch.look(await bank.watched(accounts)) };
  } catch (error) {
    logEvent({
      area: 'sync',
      message: 'Couldn’t check the bank for changes',
      details: { error: messageOf(error) },
    });
    return { seen: null, waitMs: error instanceof ReconnectRequiredError ? QUIET_MS : RETRY_MS };
  }
}

interface RememberForInput {
  jobContext: JobContext;
  watch: BankWatch;
  glanced: Glance;
  synced: readonly SyncResult[];
}

async function rememberFor({
  jobContext: { person },
  watch,
  glanced,
  synced,
}: RememberForInput): Promise<void> {
  if (glanced.seen === null) {
    await watch.remember({ personId: person.id, seen: null, waitMs: glanced.waitMs });
  } else if (synced.some((result) => hasText(result.error))) {
    await watch.remember({ personId: person.id, seen: null, waitMs: RETRY_MS });
  } else {
    await watch.remember({ personId: person.id, seen: glanced.seen, waitMs: QUIET_MS });
  }
}

interface SyncWhatsNewInput {
  context: JobContext;
  watch: BankWatch;
  address: string;
}

async function syncWhatsNew({ context, watch, address }: SyncWhatsNewInput): Promise<SyncResult[]> {
  const { bank, autoBudgeter, warnings } = context;
  const accounts = await bank.accountsWithPots();
  const glanced = await glance({ jobContext: context, accounts, watch });
  const before = await autoBudgeter.beforeSync();
  const synced = await bank.syncAll({ only: accounts.map((account) => account.id) });
  await rememberFor({ jobContext: context, watch, glanced, synced });
  const { origin } = new URL(address);
  await autoBudgeter.afterSync({ results: synced, via: 'quick sync', origin, before });
  await warnings.check(origin);
  return synced;
}

export interface QuickSyncInput {
  context: JobContext;
  watch: BankWatch;
  why: string;
  address: string;
}

export async function quickSync({
  context,
  watch,
  why,
  address,
}: QuickSyncInput): Promise<SyncResult[]> {
  const started = Date.now();
  const results = await withLock({
    repository: context.repository,
    key: QUICK_SYNC_KEY,
    times: QUICK_SYNC_LOCK,
    now: context.now,
    work: () => syncWhatsNew({ context, watch, address }),
    busy: () => [],
  });
  logEvent({
    area: 'sync',
    message: 'Quick sync',
    details: { person: context.person.id, why, ms: Date.now() - started, results },
  });
  return results;
}
