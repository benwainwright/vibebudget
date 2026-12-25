import { secretsMatch } from '../auth.ts';
import { bearer } from '../routes/context.ts';
import type { BankWatch } from './bank-watch.ts';

export const QUICK_SYNC_PATH = '/api/cron/quick-sync';

export async function quietMinute(request: Request, cronSecret: string | undefined, watch: BankWatch | null): Promise<Response | null> {
  if (new URL(request.url).pathname !== QUICK_SYNC_PATH || !watch || !cronSecret) return null;
  if (!secretsMatch(bearer(request.headers.get('authorization') ?? undefined), cronSecret)) return null;
  return (await watch.due()) === null ? Response.json({ results: [] }) : null;
}
