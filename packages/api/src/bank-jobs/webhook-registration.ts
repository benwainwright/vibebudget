import { webhookSecret } from '../auth.ts';
import type { WebhookResult } from '../bank-service/index.ts';
import { logEvent, maskWebhookUrl } from '../log.ts';
import { WEBHOOK_PATH } from '../monzo/provider.ts';
import type { JobContext } from './context.ts';
import type { WebhookStatuses } from './webhook-statuses.ts';

const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

/**
 * Where Monzo should send webhooks, given the address the app was reached at.
 * Monzo can only reach a public https address, so there is none while
 * developing on localhost.
 */
function webhookUrl(requestUrl: string, secret: string): string | null {
  const { protocol, hostname, origin } = new URL(requestUrl);
  if (protocol !== 'https:' || LOCAL_HOSTS.includes(hostname)) return null;
  return `${origin}${WEBHOOK_PATH}${secret}`;
}

const masked = (urls: string[] | undefined) => urls?.map(maskWebhookUrl);

function logResult({ accountId, error, found, removed, added }: WebhookResult, url: string, why: string): void {
  const about = { account: accountId, url: maskWebhookUrl(url) };
  if (error) logEvent('webhook', `Couldn’t register the webhook (${why})`, { ...about, error });
  else logEvent('webhook', `Webhook checked (${why})`, { ...about, alreadyThere: masked(found), removed: masked(removed), added });
}

/** Asks Monzo to tell the app about each account's transactions as they happen. */
export class WebhookRegistration {
  constructor(
    private readonly context: JobContext,
    private readonly statuses: WebhookStatuses,
  ) {}

  /** `why` says in the log what set it off. */
  async register(requestUrl: string, why: string): Promise<WebhookResult[]> {
    const { deps, person, bank } = this.context;
    const url = webhookUrl(requestUrl, webhookSecret(deps.authSecret, person.id));
    if (!url) {
      logEvent('webhook', `Not registering webhooks (${why}): Monzo can only reach a public https address`, {
        address: new URL(requestUrl).origin,
      });
      return [];
    }
    const results = await bank.ensureWebhooks(url);
    for (const result of results) {
      await this.noteResult(result, url);
      logResult(result, url, why);
    }
    if (results.length === 0) logEvent('webhook', `No linked accounts to have webhooks (${why})`);
    return results;
  }

  private async noteResult({ accountId, error }: WebhookResult, url: string): Promise<void> {
    await this.statuses.note(accountId, {
      checkedAt: this.context.now().toISOString(),
      address: error ? null : maskWebhookUrl(url),
      error: error ?? null,
    });
  }
}
