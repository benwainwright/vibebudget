import type { JobContext } from './context.ts';
import { dailySync } from './daily-sync.ts';
import { quickSync, type QuickSyncInput } from './quick-sync.ts';
import type { MonzoWebhookMessage } from './webhook-message.ts';
import { WebhookRecorder } from './webhook-recorder.ts';
import { WebhookRegistration } from './webhook-registration.ts';

export function bankJobs(context: JobContext) {
  const registration = new WebhookRegistration(context);
  const recorder = new WebhookRecorder(context);
  const isNewMonthDue = async () =>
    (await context.pots.newMonthDue()) || (await context.autoBudgeter.newMonthDue());
  const daily = (address: string) =>
    dailySync({ jobContext: context, webhooks: registration, address });
  return {
    registerWebhooks: (requestUrl: string, why: string) => registration.register(requestUrl, why),
    quickSync: (request: Omit<QuickSyncInput, 'context'>) => quickSync({ context, ...request }),
    dailySync: daily,
    midnightSync: async (address: string) =>
      (await isNewMonthDue()) ? daily(address) : { results: [] },
    webhook: (message: MonzoWebhookMessage, address: string) => recorder.record(message, address),
  };
}

export type BankJobs = ReturnType<typeof bankJobs>;
