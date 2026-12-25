import { QUIET_MS, RETRY_MS, type BankWatch, type Seen } from '../bank-watch/index.ts';
import type { LinkedAccount } from '../repository/index.ts';
import type { SyncResult } from '../bank-service/index.ts';
import { messageOf, ReconnectRequiredError } from '../errors.ts';
import { withLock } from '../lock.ts';
import { logEvent } from '../log.ts';
import type { JobContext } from './context.ts';

/** Keeps two quick syncs from running at once; one that finds another running leaves it to that one. */
const QUICK_SYNC_KEY = 'quickSyncLock';
const QUICK_SYNC_LOCK = { holdMs: 120_000, waitMs: 0, pollMs: 0 };

/** What the bank held just before a sync, or how long to wait before asking again when it couldn't say. */
type Glance = { seen: Seen } | { seen: null; waitMs: number };

async function glance({ bank }: JobContext, accounts: readonly LinkedAccount[], watch: BankWatch): Promise<Glance> {
  try {
    return { seen: await watch.look(await bank.watched(accounts)) };
  } catch (error) {
    logEvent('sync', 'Couldn’t check the bank for changes', { error: messageOf(error) });
    // Nothing changes until you reconnect, so there's no hurry. Syncing says so in the app.
    return { seen: null, waitMs: error instanceof ReconnectRequiredError ? QUIET_MS : RETRY_MS };
  }
}

async function rememberFor({ person }: JobContext, watch: BankWatch, glanced: Glance, synced: readonly SyncResult[]): Promise<void> {
  if (glanced.seen === null) await watch.remember(person.id, null, glanced.waitMs);
  else if (synced.some((result) => result.error)) await watch.remember(person.id, null, RETRY_MS);
  else await watch.remember(person.id, glanced.seen, QUIET_MS);
}

async function syncWhatsNew(context: JobContext, watch: BankWatch, address: string): Promise<SyncResult[]> {
  const { bank, autoBudgeter, warnings } = context;
  const accounts = await bank.accountsWithPots();
  // Before syncing, so anything that happens meanwhile is noticed the next minute.
  const glanced = await glance(context, accounts, watch);
  const before = await autoBudgeter.beforeSync();
  const synced = await bank.syncAll({ only: accounts.map((account) => account.id) });
  await rememberFor(context, watch, glanced, synced);
  const { origin } = new URL(address);
  await autoBudgeter.afterSync(synced, 'quick sync', origin, before);
  await warnings.check(origin);
  return synced;
}

/** Syncs what's new. It doesn't bring the pots into line, as you may still be changing the budget. */
export async function quickSync(context: JobContext, watch: BankWatch, why: string, address: string): Promise<SyncResult[]> {
  const started = Date.now();
  const results = await withLock(
    context.repository,
    QUICK_SYNC_KEY,
    QUICK_SYNC_LOCK,
    context.now,
    () => syncWhatsNew(context, watch, address),
    () => [],
  );
  logEvent('sync', 'Quick sync', { person: context.person.id, why, ms: Date.now() - started, results });
  return results;
}
