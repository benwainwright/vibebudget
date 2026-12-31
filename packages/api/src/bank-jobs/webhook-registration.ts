import { hasText } from '@budget/core';
import { buildWebhookSecret } from '#src/auth.ts';
import type { WebhookResult } from '#src/bank-service/types.ts';
import { logEvent, maskWebhookUrl } from '#src/log.ts';
import { WEBHOOK_PATH } from '#src/monzo/provider.ts';
import type { JobContext } from './context.ts';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

function buildWebhookUrl(requestUrl: string, secret: string): string | null {
  const { protocol, hostname, origin } = new URL(requestUrl);
  return protocol !== 'https:' || LOCAL_HOSTS.has(hostname) ? null : `${origin}${WEBHOOK_PATH}${secret}`;
}

const maskUrls = (urls: string[] | undefined) => urls?.map((url) => maskWebhookUrl(url));

interface LogResultInput {
  webhookResult: WebhookResult;
  url: string;
  why: string;
}

function logResult({ webhookResult: { accountId, error, found, removed, added }, url, why }: LogResultInput): void {
  const about = { account: accountId, url: maskWebhookUrl(url) };
  if (hasText(error)) {
    logEvent({ area: 'webhook', message: `Couldn’t register the webhook (${why})`, details: { ...about, error } });
  } else {
    logEvent({
      area: 'webhook',
      message: `Webhook checked (${why})`,
      details: { ...about, alreadyThere: maskUrls(found), removed: maskUrls(removed), added },
    });
  }
}

export class WebhookRegistration {
  public constructor(private readonly context: JobContext) {}

  public async register(requestUrl: string, why: string): Promise<WebhookResult[]> {
    const { deps, person, bank } = this.context;
    const url = buildWebhookUrl(requestUrl, buildWebhookSecret(deps.authSecret, person.id));
    if (!hasText(url)) {
      logEvent({
        area: 'webhook',
        message: `Not registering webhooks (${why}): Monzo can only reach a public https address`,
        details: {
          address: new URL(requestUrl).origin,
        },
      });
      return [];
    }
    const results = await bank.ensureWebhooks(url);
    for (const result of results) {
      logResult({ webhookResult: result, url, why });
    }
    if (results.length === 0) {
      logEvent({ area: 'webhook', message: `No linked accounts to have webhooks (${why})` });
    }
    return results;
  }
}
