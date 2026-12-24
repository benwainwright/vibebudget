import { completeBankLinkSchema, institutionsQuerySchema, startBankLinkSchema, type WebhookStatus } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { type Context, Hono } from 'hono';
import { z } from 'zod';
import { logEvent, maskWebhookUrl } from '../log.ts';
import { secretsMatch, webhookSecret } from '../auth.ts';
import { QUIET_MS, RETRY_MS } from '../bank-watch.ts';
import { ReconnectRequiredError } from '../errors.ts';
import { withLock } from '../lock.ts';
import { WEBHOOK_PATH } from '../monzo/provider.ts';
import { type MonzoTransaction } from '../monzo/client.ts';
import { mapTransaction } from '../monzo/mapping.ts';
import type { ImportedTransaction } from '../repository/index.ts';
import { type AppContext, appAddress, bearer, idParam } from './context.ts';

/** What Monzo sends: https://docs.monzo.com/#webhooks */
const monzoWebhookSchema = z.object({
  type: z.string(),
  data: z
    .object({
      account_id: z.string(),
      id: z.string(),
      amount: z.number(),
      settled: z.string().nullable(),
      decline_reason: z.string().nullable(),
      created: z.string(),
      description: z.string(),
      merchant: z.union([z.object({ name: z.string().nullish() }), z.string()]).nullable(),
      counterparty: z.object({ name: z.string().nullish() }).nullable(),
      notes: z.string().nullable(),
      scheme: z.string(),
      metadata: z.record(z.string(), z.unknown()),
    })
    .partial()
    .optional(),
});

/**
 * Where Monzo should send webhooks, given the address the app was reached at.
 * Monzo can only reach a public https address, so there is none while
 * developing on localhost.
 */
function webhookUrl(requestUrl: string, authSecret: string): string | null {
  const { protocol, hostname, origin } = new URL(requestUrl);
  if (protocol !== 'https:' || hostname === 'localhost' || hostname === '127.0.0.1') return null;
  return `${origin}${WEBHOOK_PATH}${webhookSecret(authSecret)}`;
}

/** Keeps two quick syncs from running at once; one that finds another running leaves it to that one. */
const QUICK_SYNC_KEY = 'quickSyncLock';
const QUICK_SYNC_LOCK = { holdMs: 120_000, waitMs: 0, pollMs: 0 };

/** The setting keeping an account's webhook status. */
const statusKey = (accountId: string) => `webhook-status:${accountId}`;

/** Linking and syncing banks: the cron jobs and Monzo’s webhooks too. */
export function bankRoutes({ deps, repository, bank, pots, autoBudgeter, warnings, now }: AppContext) {
  const { watch } = deps;
  const webhookStatus = async (accountId: string): Promise<WebhookStatus> => ({
    accountId,
    checkedAt: null,
    address: null,
    error: null,
    lastMessage: null,
    ...(await repository.getSetting<Partial<WebhookStatus>>(statusKey(accountId))),
  });
  const webhookStatuses = async () =>
    Promise.all(
      (await repository.linkedAccounts()).filter((account) => account.provider === 'monzo').map((account) => webhookStatus(account.id)),
    );
  /** Keeps what's new about an account's webhook, for the accounts page. */
  const noteWebhook = async (accountId: string, change: Partial<WebhookStatus>) =>
    repository.setSetting(statusKey(accountId), { ...(await webhookStatus(accountId)), ...change });
  /**
   * Pays a payment back from its category's pot straight away. Failing doesn't
   * undo recording the payment: it's tried again when the payment settles, and
   * the daily sync brings every pot into line.
   */
  const repay = async (accountId: string, { importId, potId = null }: ImportedTransaction) => {
    const about = { account: accountId, transaction: importId };
    try {
      const result = await pots.repay({ accountId, importId, potId });
      if (result)
        logEvent('pots', result.busy ? 'Didn’t repay a payment: another pot sync was still going' : 'Repaid a payment from its pot', {
          ...about,
          moves: result.made.map(({ potId: pot, amount, status, error }) => ({ pot, amount, status, error })),
        });
    } catch (error) {
      logEvent('pots', 'Couldn’t repay a payment from its pot', { ...about, error: (error as Error).message });
    }
  };
  const address = (c: Context) => appAddress(deps, c);
  const registerWebhooks = async (requestUrl: string, why: string) => {
    const url = webhookUrl(requestUrl, deps.authSecret);
    if (!url) {
      logEvent('webhook', `Not registering webhooks (${why}): Monzo can only reach a public https address`, {
        address: new URL(requestUrl).origin,
      });
      return [];
    }
    const results = await bank.ensureWebhooks(url);
    const masked = (urls: string[] | undefined) => urls?.map(maskWebhookUrl);
    for (const result of results) {
      await noteWebhook(result.accountId, {
        checkedAt: now().toISOString(),
        address: result.error ? null : maskWebhookUrl(url),
        error: result.error ?? null,
      });
      logEvent('webhook', result.error ? `Couldn’t register the webhook (${why})` : `Webhook checked (${why})`, {
        account: result.accountId,
        url: maskWebhookUrl(url),
        ...(result.error
          ? { error: result.error }
          : { alreadyThere: masked(result.found), removed: masked(result.removed), added: result.added }),
      });
    }
    if (results.length === 0) logEvent('webhook', `No linked accounts can have webhooks (${why})`);
    return results;
  };

  return (
    new Hono()
      // Vercel Cron calls these with "Authorization: Bearer $CRON_SECRET".
      .use('/cron/*', async (c, next) => {
        if (!deps.cronSecret || !secretsMatch(bearer(c.req.header('authorization')), deps.cronSecret)) {
          return c.json({ error: 'Forbidden' }, 403);
        }
        return next();
      })

      /**
       * Every minute: syncs what's new if the bank says money has moved. When
       * it hasn't, on Vercel this isn't reached (see quietMinute), so the
       * database stays asleep. It doesn't bring the pots into line, as you may
       * still be changing the budget.
       */
      .get('/cron/quick-sync', async (c) => {
        const why = watch && (await watch.due());
        if (!why) return c.json({ results: [] }, 200);
        const started = Date.now();
        const results = await withLock(
          repository,
          QUICK_SYNC_KEY,
          QUICK_SYNC_LOCK,
          now,
          async () => {
            const accounts = await bank.accountsWithPots();
            // Before syncing, so anything that happens meanwhile is noticed the next minute.
            let waitMs = RETRY_MS;
            const seen = await bank
              .watched(accounts)
              .then((watched) => watch.look(watched))
              .catch((error: Error) => {
                // Nothing changes until you reconnect, so there's no hurry. Syncing says so in the app.
                if (error instanceof ReconnectRequiredError) waitMs = QUIET_MS;
                logEvent('sync', 'Couldn’t check the bank for changes', { error: error.message });
                return null;
              });
            const before = await autoBudgeter.beforeSync();
            const synced = await bank.syncAll({ only: accounts.map((account) => account.id) });
            const worked = seen !== null && synced.every((result) => !result.error);
            await watch.remember(worked ? seen : null, worked ? QUIET_MS : waitMs);
            const { origin } = new URL(address(c));
            await autoBudgeter.afterSync(synced, 'quick sync', origin, before);
            await warnings.check(origin);
            return synced;
          },
          () => [],
        );
        logEvent('sync', 'Quick sync', { why, ms: Date.now() - started, results });
        return c.json({ results }, 200);
      })

      // Every day: the same for every account, looking back over the last few weeks.
      .get('/cron/sync', async (c) => {
        if (!bank.enabled) return c.json({ results: [] }, 200);
        const before = await autoBudgeter.beforeSync();
        const results = await bank.syncAll({ full: true });
        const origin = address(c);
        const autoBudget = await autoBudgeter.afterSync(results, 'daily sync', new URL(origin).origin, before);
        // Daily, so money moves out of the later pot when a new month is near. Auto budget has already synced the pots.
        const potResult = autoBudget
          ? autoBudget.pots
          : await pots.run({ justSynced: true }).catch((error: Error) => ({ error: error.message }));
        // Daily, so webhooks come back if Monzo drops them or the app moves address.
        const webhooks = await registerWebhooks(origin, 'daily sync');
        const warned = await warnings.check(new URL(origin).origin);
        return c.json({ results, pots: potResult, webhooks, warned, ...(autoBudget ? { autoBudget } : {}) }, 200);
      })

      /**
       * Monzo calls this as each transaction happens, and each time one changes,
       * sending the transaction with it. The app records it from that, as pending
       * until it settles and then in the ledger, so it shows straight away
       * without asking Monzo, whose list can lag behind its webhooks. Repeats
       * change nothing. Syncing reconciles with Monzo's list, and catches
       * anything a lost webhook missed.
       */
      .post(
        '/webhooks/monzo/:secret',
        // Logged before the body is checked, so a message in a shape we don't expect still shows up.
        async (c, next) => {
          logEvent('webhook', 'Monzo called the webhook', { contentType: c.req.header('content-type') ?? null });
          await next();
          if (c.res.status === 400) logEvent('webhook', 'Monzo’s message wasn’t in the shape expected', { body: await c.req.text() });
        },
        zValidator('json', monzoWebhookSchema),
        async (c) => {
          if (!secretsMatch(c.req.param('secret'), webhookSecret(deps.authSecret))) {
            logEvent('webhook', 'Refused: the secret in the address is wrong (AUTH_SECRET may have changed since it was registered)');
            return c.json({ error: 'Forbidden' }, 403);
          }
          const { type, data } = c.req.valid('json');
          if ((type !== 'transaction.created' && type !== 'transaction.updated') || !data?.account_id) {
            logEvent('webhook', 'Ignored: not about a transaction', { type, account: data?.account_id ?? null });
            return c.json({ ignored: true }, 200);
          }
          const about = {
            monzoAccount: data.account_id,
            transaction: data.id ?? null,
            amount: data.amount ?? null,
            settled: Boolean(data.settled),
          };
          const account = (await repository.linkedAccounts()).find(
            (candidate) => candidate.provider === 'monzo' && candidate.externalId === data.account_id,
          );
          if (!account) {
            logEvent('webhook', 'Ignored: no linked account has that Monzo id', { monzoAccount: data.account_id });
            return c.json({ ignored: true }, 200);
          }
          const heard = (outcome: string) =>
            noteWebhook(account.id, { lastMessage: { at: now().toISOString(), outcome, amount: data.amount ?? null } });
          // Declined payments and card checks are never imported.
          if (data.decline_reason || data.amount === 0) {
            // One that was pending until now, such as a hold that was let go, isn't spent after all.
            if (data.id) await repository.removePending(account.id, data.id);
            logEvent('webhook', 'Ignored: a transaction the app leaves out', { type, ...about });
            await heard('Left out: declined, or a card check');
            return c.json({ ignored: true }, 200);
          }
          if (!data.id || !data.created || !data.description || data.amount === undefined) {
            logEvent('webhook', 'Ignored: the transaction’s details are missing; the next sync will bring it in', { type, ...about });
            await heard('Left out: details missing, so syncing brings it in');
            return c.json({ ignored: true }, 200);
          }
          try {
            // Only settled payments change the ledger, so nothing else can set auto budget off.
            const before = data.settled ? await autoBudgeter.beforeSync() : null;
            const payment = mapTransaction(data as MonzoTransaction);
            const result = await bank.recordFromBank(account.id, payment, Boolean(data.settled));
            if (!result) {
              logEvent('webhook', 'Ignored: money moved to or from a pot the app doesn’t have yet; the next sync will bring it in', about);
              await heard('Left for syncing: a pot the app doesn’t have yet');
              return c.json({ ignored: true }, 200);
            }
            const origin = new URL(address(c)).origin;
            const budgeted = await autoBudgeter.afterSync([result], 'webhook', origin, before);
            // Auto budget has already brought every pot into line.
            // Money put in a pot counts too, when that's spending it; otherwise it has no category to repay from.
            if (!budgeted && payment.amount < 0) await repay(account.id, payment);
            await warnings.check(origin);
            logEvent('webhook', data.settled ? 'Recorded in the ledger' : 'Recorded as pending', {
              account: account.id,
              ...about,
              imported: result.imported,
            });
            await heard(data.settled ? 'Recorded' : 'Recorded as pending');
            return c.json({ imported: result.imported }, 200);
          } catch (error) {
            // An error makes Monzo send it again later, which is safe: recording it twice changes nothing.
            logEvent('webhook', 'Recording failed, so Monzo will try again', { ...about, error: (error as Error).message });
            await heard('Recording failed, so Monzo will send it again');
            return c.json({ error: (error as Error).message }, 500);
          }
        },
      )

      .get('/bank/status', (c) => c.json({ enabled: bank.enabled, providers: bank.providerIds }, 200))

      .get('/bank/institutions', zValidator('query', institutionsQuerySchema), async (c) => {
        const { country, provider } = c.req.valid('query');
        return c.json(await bank.institutions(country, provider), 200);
      })

      .post('/bank/links', zValidator('json', startBankLinkSchema), async (c) => {
        const { institutionId, redirectOrigin, provider } = c.req.valid('json');
        return c.json(await bank.startLink(institutionId, redirectOrigin, provider), 201);
      })

      .post('/bank/links/:id/complete', zValidator('param', idParam), zValidator('json', completeBankLinkSchema), async (c) => {
        const linked = await bank.completeLink(c.req.valid('param').id, c.req.valid('json').code);
        await registerWebhooks(address(c), 'bank linked');
        return c.json(linked, 200);
      })

      /** How each Monzo account's webhook stands. */
      .get('/bank/webhooks', async (c) => c.json(await webhookStatuses(), 200))

      /** Makes sure Monzo has each account's webhook, at the app's address, without waiting for the daily sync. */
      .post('/bank/webhooks/check', async (c) => {
        await registerWebhooks(address(c), 'checked by hand');
        return c.json(await webhookStatuses(), 200);
      })

      .post('/bank/sync', async (c) => {
        const before = await autoBudgeter.beforeSync();
        const results = await bank.syncAll();
        const autoBudget = await autoBudgeter.afterSync(results, 'sync', new URL(address(c)).origin, before);
        // So webhooks can be put right without waiting for the daily sync.
        const webhooks = await registerWebhooks(address(c), 'sync');
        return c.json({ results, webhooks, ...(autoBudget ? { autoBudget } : {}) }, 200);
      })
  );
}
