import type { BankWatch } from '../bank-watch/index.ts';
import type { JobContext } from './context.ts';
import { dailySync } from './daily-sync.ts';
import { quickSync } from './quick-sync.ts';
import type { MonzoWebhookMessage } from './webhook-message.ts';
import { WebhookRecorder } from './webhook-recorder.ts';
import { WebhookRegistration } from './webhook-registration.ts';
import { WebhookStatuses } from './webhook-statuses.ts';

export function bankJobs(context: JobContext) {
  const statuses = new WebhookStatuses(context.repository);
  const registration = new WebhookRegistration(context, statuses);
  const recorder = new WebhookRecorder(context, statuses);
  const daily = (address: string) => dailySync({ jobContext: context, webhooks: registration, address });
  return {
    webhookStatuses: () => statuses.list(),
    registerWebhooks: (requestUrl: string, why: string) => registration.register(requestUrl, why),
    quickSync: (watch: BankWatch, why: string, address: string) => quickSync({ context, watch, why, address }),
    dailySync: daily,
    midnightSync: async (address: string) => ((await context.pots.newMonthDue()) ? daily(address) : { results: [] }),
    webhook: (message: MonzoWebhookMessage, address: string) => recorder.record(message, address),
  };
}

export type BankJobs = ReturnType<typeof bankJobs>;
