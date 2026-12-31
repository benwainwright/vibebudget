import { hasText } from '@budget/core';
import { areSecretsEqual } from '#src/auth.ts';
import { readBearer } from '#src/routes/context.ts';
import type { BankWatch } from './bank-watch.ts';

export const QUICK_SYNC_PATH = '/api/cron/quick-sync';

interface QuietMinuteInput {
  request: Request;
  cronSecret: string | undefined;
  watch: BankWatch | null;
}

export async function answerQuietMinute({ request, cronSecret, watch }: QuietMinuteInput): Promise<Response | null> {
  if (
    !watch ||
    !hasText(cronSecret) ||
    new URL(request.url).pathname !== QUICK_SYNC_PATH ||
    !areSecretsEqual(readBearer(request.headers.get('authorization') ?? undefined), cronSecret)
  ) {
    return null;
  }
  return (await watch.findDue()) === null ? Response.json({ results: [] }, { headers: { 'cache-control': 'no-store' } }) : null;
}
