import type { JobContext } from './context.ts';
import { runDailySync } from './daily-sync.ts';
import { runQuickSync, type QuickSyncInput } from './quick-sync.ts';
import type { MonzoWebhookMessage } from './webhook-message.ts';
import { WebhookRecorder } from './webhook-recorder.ts';
import { WebhookRegistration } from './webhook-registration.ts';

export function buildBankJobs(context: JobContext) {
  const registration = new WebhookRegistration(context);
  const recorder = new WebhookRecorder(context);
  const isNewMonthDue = async () => (await context.pots.isNewMonthDue()) || (await context.autoBudgeter.isNewMonthDue());
  const syncDaily = (address: string) => runDailySync({ jobContext: context, webhooks: registration, address });
  return {
    registerWebhooks: (requestUrl: string, why: string) => registration.register(requestUrl, why),
    quickSync: (request: Omit<QuickSyncInput, 'context'>) => runQuickSync({ context, ...request }),
    dailySync: syncDaily,
    midnightSync: async (address: string) => ((await isNewMonthDue()) ? syncDaily(address) : { results: [] }),
    receiveWebhook: (message: MonzoWebhookMessage, address: string) => recorder.record(message, address),
  };
}

export type BankJobs = ReturnType<typeof buildBankJobs>;
