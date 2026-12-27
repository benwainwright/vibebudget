import { messageOf } from '@budget/core';
import { attempt } from '#src/attempt.ts';
import type { JobContext } from './context.ts';
import type { WebhookRegistration } from './webhook-registration.ts';

interface DailySyncInput {
  jobContext: JobContext;
  webhooks: WebhookRegistration;
  address: string;
}

export async function dailySync({
  jobContext: { bank, autoBudgeter, pots, warnings },
  webhooks,
  address,
}: DailySyncInput) {
  if (!bank.enabled) {
    return { results: [] };
  }
  const { origin } = new URL(address);
  const before = await autoBudgeter.beforeSync();
  const results = await bank.syncAll({ full: true });
  const autoBudget = await autoBudgeter.afterSync({ results, via: 'daily sync', origin, before });
  const potResult = autoBudget ? autoBudget.pots : await syncPots(pots);
  const registered = await webhooks.register(address, 'daily sync');
  const warned = await warnings.check(origin);
  return {
    results,
    pots: potResult,
    webhooks: registered,
    warned,
    ...(autoBudget && { autoBudget }),
  };
}

const syncPots = (pots: JobContext['pots']) =>
  attempt(
    () => pots.run({ justSynced: true }),
    (error) => ({ error: messageOf(error) }),
  );
