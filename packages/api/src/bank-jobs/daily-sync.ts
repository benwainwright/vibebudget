import { messageOf } from '../errors.ts';
import type { JobContext } from './context.ts';
import type { WebhookRegistration } from './webhook-registration.ts';

/** Syncs every account, looking back over the last few weeks. */
export async function dailySync({ bank, autoBudgeter, pots, warnings }: JobContext, webhooks: WebhookRegistration, address: string) {
  if (!bank.enabled) return { results: [] };
  const { origin } = new URL(address);
  const before = await autoBudgeter.beforeSync();
  const results = await bank.syncAll({ full: true });
  const autoBudget = await autoBudgeter.afterSync(results, 'daily sync', origin, before);
  // Daily, in case money for a new month couldn't move at midnight. Auto budget has already synced the pots.
  const potResult = autoBudget ? autoBudget.pots : await syncPots(pots);
  // Daily, so webhooks come back if Monzo drops them or the app moves address.
  const registered = await webhooks.register(address, 'daily sync');
  const warned = await warnings.check(origin);
  return { results, pots: potResult, webhooks: registered, warned, ...(autoBudget ? { autoBudget } : {}) };
}

const syncPots = (pots: JobContext['pots']) => pots.run({ justSynced: true }).catch((error: unknown) => ({ error: messageOf(error) }));
