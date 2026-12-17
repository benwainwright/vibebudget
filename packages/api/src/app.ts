import {
  assignSchema,
  formatMoney,
  INCOME_CATEGORY_ID,
  matchesQuery,
  parseQuery,
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  completeBankLinkSchema,
  computeBudget,
  withScheduled,
  payPeriod,
  billsAtRisk,
  upcomingPayments,
  type Dashboard,
  createAccountSchema,
  createCategorySchema,
  createGroupSchema,
  createTransactionSchema,
  deleteCategorySchema,
  institutionsQuerySchema,
  loginSchema,
  monthSchema,
  moveMoneySchema,
  potSettingsSchema,
  dashboardLayoutSchema,
  previewMatchSchema,
  recurringSchema,
  reorderSchema,
  ruleSchema,
  splitsSchema,
  targetSchema,
  startBankLinkSchema,
  toIsoDate,
  addMonths,
  monthOf,
  transactionQuerySchema,
  reportQuerySchema,
  forecastQuerySchema,
  handEntrySchema,
  pairPendingSchema,
  pairSchema,
  forecast,
  pendingCategorySchema,
  mergePayeesSchema,
  updateAccountSchema,
  updateCategorySchema,
  updateGroupSchema,
  updateRecurringSchema,
  updateRuleSchema,
  updateTransactionSchema,
} from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { gunzipSync } from 'node:zlib';
import { Automation } from './automation.ts';
import { parseExport } from './data-transfer.ts';
import { logEvent, maskWebhookUrl } from './log.ts';
import { createSessionToken, isValidSessionToken, secretsMatch, webhookSecret } from './auth.ts';
import { WEBHOOK_PATH } from './monzo/provider.ts';
import type { BankService } from './bank-service.ts';
import { ApprovalPendingError, BadRequestError, NotFoundError, ReconnectRequiredError } from './errors.ts';
import { EnableBankingError } from './enablebanking/client.ts';
import { MonzoError, type MonzoTransaction } from './monzo/client.ts';
import { mapTransaction } from './monzo/mapping.ts';
import { GoCardlessError } from './gocardless/client.ts';
import { AutoBudgeter } from './auto-budget.ts';
import { PotSync } from './pot-sync.ts';
import type { Repository, TransactionFilter } from './repository.ts';
import { vapidKeys, Warnings, webPushSender, type PushSender } from './warnings.ts';

export interface AppDependencies {
  repository: Repository;
  bank: BankService;
  appPassword: string;
  authSecret: string;
  cronSecret: string | undefined;
  now?: () => Date;
  /** Sends push notifications; the Web Push protocol unless a test gives another. */
  sendPush?: PushSender;
}

const monthParam = z.object({ month: monthSchema });
const idParam = z.object({ id: z.string().min(1) });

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

/**
 * The address the app was reached at from outside. Behind a proxy such as
 * Vercel's, the request reaches the app over plain http, and the proxy says
 * in x-forwarded-proto that it really came in over https.
 */
function publicUrl(requestUrl: string, forwardedProto: string | undefined): string {
  const url = new URL(requestUrl);
  const proto = forwardedProto?.split(',')[0]?.trim();
  if (proto === 'https' || proto === 'http') url.protocol = `${proto}:`;
  return url.toString();
}

/** A browser's push subscription, as PushSubscription.toJSON() gives it. */
const pushSubscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(2000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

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

function bearer(header: string | undefined): string {
  return header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
}

/** Wrong passwords allowed from one address in a window before it has to wait. */
export const SIGN_IN_ATTEMPTS = 10;
export const SIGN_IN_WINDOW_MS = 15 * 60 * 1000;

/** The caller's address: the first in X-Forwarded-For (set by Vercel), or one shared bucket without it. */
const clientAddress = (forwarded: string | undefined) => forwarded?.split(',')[0]?.trim() || 'unknown';

/**
 * Slows down password guessing: after too many wrong passwords from one
 * address, signing in from it is refused until the window passes. Kept in
 * memory, so each server instance counts on its own.
 */
class SignInLimiter {
  private readonly failures = new Map<string, number[]>();

  private recent(address: string, at: Date): number[] {
    const since = at.getTime() - SIGN_IN_WINDOW_MS;
    const times = (this.failures.get(address) ?? []).filter((time) => time > since);
    this.failures.set(address, times);
    return times;
  }

  blocked(address: string, at: Date): boolean {
    return this.recent(address, at).length >= SIGN_IN_ATTEMPTS;
  }

  failed(address: string, at: Date): void {
    this.recent(address, at).push(at.getTime());
  }
}

export function createApp(deps: AppDependencies) {
  const { repository, bank } = deps;
  const now = deps.now ?? (() => new Date());
  const automation = new Automation(repository);
  const pots = new PotSync(repository, bank, now);
  const autoBudgeter = new AutoBudgeter(repository, pots, now);
  const warnings = new Warnings(repository, now, deps.sendPush ?? webPushSender(deps.authSecret));
  const signIns = new SignInLimiter();
  const recurringSummary = async (recurringId: string) =>
    (await automation.recurringSummaries()).find((summary) => summary.id === recurringId);

  const app = new Hono().basePath('/api');

  app.onError((error, c) => {
    if (error instanceof HTTPException) return error.getResponse();
    if (error instanceof NotFoundError) return c.json({ error: error.message }, 404);
    if (error instanceof BadRequestError) return c.json({ error: error.message }, 400);
    if (error instanceof ApprovalPendingError) return c.json({ error: error.message, code: 'approval_pending' }, 409);
    if (error instanceof ReconnectRequiredError) return c.json({ error: error.message, code: 'reconnect_required' }, 409);
    if (error instanceof GoCardlessError || error instanceof EnableBankingError || error instanceof MonzoError) {
      return c.json({ error: error.message }, 502);
    }
    console.error(error);
    return c.json({ error: 'Something went wrong' }, 500);
  });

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

  // Everything except signing in, health checks, the cron job and bank webhooks needs a session.
  app.use('*', async (c, next) => {
    const path = c.req.path;
    if (path === '/api/health' || path === '/api/auth/login' || path === '/api/cron/sync' || path.startsWith(WEBHOOK_PATH)) {
      return next();
    }
    if (!(await isValidSessionToken(bearer(c.req.header('authorization')), deps.authSecret))) {
      return c.json({ error: 'Not signed in' }, 401);
    }
    return next();
  });

  const routes = app
    .get('/health', (c) => c.json({ ok: true }))

    .post('/auth/login', zValidator('json', loginSchema), async (c) => {
      const caller = clientAddress(c.req.header('x-forwarded-for'));
      if (signIns.blocked(caller, now())) {
        return c.json({ error: 'Too many wrong passwords. Try again in a few minutes.' }, 429);
      }
      if (!secretsMatch(c.req.valid('json').password, deps.appPassword)) {
        signIns.failed(caller, now());
        return c.json({ error: 'Wrong password' }, 401);
      }
      return c.json({ token: await createSessionToken(deps.authSecret, now()) }, 200);
    })

    // Vercel Cron calls this daily with "Authorization: Bearer $CRON_SECRET".
    .get('/cron/sync', async (c) => {
      if (!deps.cronSecret || !secretsMatch(bearer(c.req.header('authorization')), deps.cronSecret)) {
        return c.json({ error: 'Forbidden' }, 403);
      }
      if (!bank.enabled) return c.json({ results: [] }, 200);
      const results = await bank.syncAll();
      const autoBudget = await autoBudgeter.afterSync(results);
      // Daily, so money moves out of the later pot when a new month is near. Auto budget has already synced the pots.
      const potResult = autoBudget ? autoBudget.pots : await pots.run().catch((error: Error) => ({ error: error.message }));
      // Daily, so webhooks come back if Monzo drops them or the app moves address.
      const address = publicUrl(c.req.url, c.req.header('x-forwarded-proto'));
      const webhooks = await registerWebhooks(address, 'daily sync');
      const warned = await warnings.check(new URL(address).origin);
      return c.json({ results, pots: potResult, webhooks, warned, ...(autoBudget ? { autoBudget } : {}) }, 200);
    })

    /**
     * Monzo calls this as each transaction happens, and each time one changes,
     * sending the transaction with it. The app records it from that, as pending
     * until it settles and then in the ledger, so it shows straight away
     * without asking Monzo, whose list can lag behind its webhooks. Repeats
     * change nothing. The hourly sync reconciles with Monzo's list, and catches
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
        // Declined payments and card checks are never imported.
        if (data.decline_reason || data.amount === 0) {
          logEvent('webhook', 'Ignored: a transaction the app leaves out', { type, ...about });
          return c.json({ ignored: true }, 200);
        }
        if (!data.id || !data.created || !data.description || data.amount === undefined) {
          logEvent('webhook', 'Ignored: the transaction’s details are missing; the hourly sync will bring it in', { type, ...about });
          return c.json({ ignored: true }, 200);
        }
        const account = (await repository.linkedAccounts()).find(
          (candidate) => candidate.provider === 'monzo' && candidate.externalId === data.account_id,
        );
        if (!account) {
          logEvent('webhook', 'Ignored: no linked account has that Monzo id', { monzoAccount: data.account_id });
          return c.json({ ignored: true }, 200);
        }
        try {
          const result = await bank.recordFromBank(account.id, mapTransaction(data as MonzoTransaction), Boolean(data.settled));
          if (!result) {
            logEvent('webhook', 'Ignored: money moved to or from a pot the app doesn’t have yet; the hourly sync will bring it in', about);
            return c.json({ ignored: true }, 200);
          }
          await autoBudgeter.afterSync([result]);
          await warnings.check(new URL(publicUrl(c.req.url, c.req.header('x-forwarded-proto'))).origin);
          logEvent('webhook', data.settled ? 'Recorded in the ledger' : 'Recorded as pending', {
            account: account.id,
            ...about,
            imported: result.imported,
          });
          return c.json({ imported: result.imported }, 200);
        } catch (error) {
          // An error makes Monzo send it again later, which is safe: recording it twice changes nothing.
          logEvent('webhook', 'Recording failed, so Monzo will try again', { ...about, error: (error as Error).message });
          return c.json({ error: (error as Error).message }, 500);
        }
      },
    )

    // Budget

    .get('/budget/:month', zValidator('param', monthParam), async (c) => {
      const today = toIsoDate(now());
      const [input, recurring, matches] = await Promise.all([
        repository.budgetInput(today),
        repository.listRecurring(),
        repository.recurringMatches(),
      ]);
      return c.json(
        withScheduled(computeBudget(input, c.req.valid('param').month), recurring, matches, today, payPeriod(recurring, today)),
        200,
      );
    })

    /** The home page: bills this pay period that their categories can't cover, and what's left to categorise. */
    .get('/dashboard', async (c) => {
      const today = toIsoDate(now());
      const [input, recurring, matches, counts] = await Promise.all([
        repository.budgetInput(today),
        repository.listRecurring(),
        repository.recurringMatches(),
        repository.uncategorisedCounts(monthOf(today)),
      ]);
      const period = payPeriod(recurring, today);
      const dashboard: Dashboard = {
        period,
        billsAtRisk: billsAtRisk(computeBudget(input, monthOf(today)), recurring, matches, period, today),
        upcoming: upcomingPayments(recurring, matches, today),
        ...counts,
        month: monthOf(today),
      };
      return c.json(dashboard, 200);
    })

    .put(
      '/budget/:month/categories/:id',
      zValidator('param', monthParam.extend(idParam.shape)),
      zValidator('json', assignSchema),
      async (c) => {
        const { month, id } = c.req.valid('param');
        return c.json(await repository.assign(month, id, c.req.valid('json').amount), 200);
      },
    )

    /** Assigns Ready to Assign to scheduled payments and targets, one pay period at a time. */
    .post('/budget/auto', async (c) => c.json(await autoBudgeter.run(), 200))

    /** Sets a category's target from this month on, until a later month's. */
    .put(
      '/budget/:month/categories/:id/target',
      zValidator('param', monthParam.extend(idParam.shape)),
      zValidator('json', targetSchema),
      async (c) => {
        const { month, id } = c.req.valid('param');
        return c.json(await repository.setTarget(month, id, c.req.valid('json')), 200);
      },
    )

    .post('/budget/:month/reset', zValidator('param', monthParam), async (c) => {
      await repository.clearAssignments(c.req.valid('param').month);
      return c.json({ ok: true }, 200);
    })

    /**
     * Takes back what each category hasn't spent, leaving it nothing available:
     * money already spent stays assigned. Leftovers from earlier months come
     * back too, so a category can end up with less than nothing assigned.
     */
    .post('/budget/:month/reset-available', zValidator('param', monthParam), async (c) => {
      const month = c.req.valid('param').month;
      const budget = computeBudget(await repository.budgetInput(toIsoDate(now())), month);
      for (const line of budget.groups.flatMap((group) => group.categories)) {
        if (line.available > 0) await repository.assign(month, line.id, line.assigned - line.available);
      }
      return c.json({ ok: true }, 200);
    })

    .post('/budget/:month/move', zValidator('param', monthParam), zValidator('json', moveMoneySchema), async (c) => {
      const { fromCategoryId, toCategoryId, amount } = c.req.valid('json');
      const month = c.req.valid('param').month;
      // Only money that's there can move: a category's available money, or Ready to Assign.
      const budget = computeBudget(await repository.budgetInput(toIsoDate(now())), month);
      const from = budget.groups.flatMap((group) => group.categories).find((line) => line.id === fromCategoryId);
      const [name, has] = fromCategoryId === INCOME_CATEGORY_ID ? ['Ready to Assign', budget.readyToAssign] : [from?.name, from?.available];
      if (has !== undefined && amount > has) {
        throw new BadRequestError(`${name} only has ${formatMoney(Math.max(has, 0))} to move`);
      }
      await repository.moveMoney(month, fromCategoryId, toCategoryId, amount);
      return c.json({ ok: true }, 200);
    })

    // Categories

    .get('/categories', async (c) => {
      const [groups, categories] = await Promise.all([repository.listGroups(), repository.listCategories()]);
      return c.json({ groups, categories }, 200);
    })

    .post('/groups', zValidator('json', createGroupSchema), async (c) =>
      c.json(await repository.createGroup(c.req.valid('json').name), 201),
    )

    .put('/groups/order', zValidator('json', reorderSchema), async (c) =>
      c.json(await repository.reorderGroups(c.req.valid('json').ids), 200),
    )

    .put('/categories/order', zValidator('json', reorderSchema), async (c) =>
      c.json(await repository.reorderCategories(c.req.valid('json').ids), 200),
    )

    .patch('/groups/:id', zValidator('param', idParam), zValidator('json', updateGroupSchema), async (c) =>
      c.json(await repository.updateGroup(c.req.valid('param').id, c.req.valid('json')), 200),
    )

    .delete('/groups/:id', zValidator('param', idParam), zValidator('query', deleteCategorySchema), async (c) => {
      await repository.deleteGroup(c.req.valid('param').id, c.req.valid('query').moveTo);
      return c.json({ ok: true }, 200);
    })

    .post('/categories', zValidator('json', createCategorySchema), async (c) => {
      const { groupId, name } = c.req.valid('json');
      return c.json(await repository.createCategory(groupId, name), 201);
    })

    .patch('/categories/:id', zValidator('param', idParam), zValidator('json', updateCategorySchema), async (c) =>
      c.json(await repository.updateCategory(c.req.valid('param').id, c.req.valid('json')), 200),
    )

    .delete('/categories/:id', zValidator('param', idParam), zValidator('query', deleteCategorySchema), async (c) => {
      await repository.deleteCategory(c.req.valid('param').id, c.req.valid('query').moveTo);
      return c.json({ ok: true }, 200);
    })

    // Accounts

    .get('/accounts', async (c) => c.json(await repository.listAccounts(), 200))

    .post('/accounts', zValidator('json', createAccountSchema), async (c) =>
      c.json(await repository.createAccount(c.req.valid('json'), toIsoDate(now())), 201),
    )

    .patch('/accounts/:id', zValidator('param', idParam), zValidator('json', updateAccountSchema), async (c) =>
      c.json(await repository.updateAccount(c.req.valid('param').id, c.req.valid('json')), 200),
    )

    .delete('/accounts/:id', zValidator('param', idParam), async (c) => {
      await repository.deleteAccount(c.req.valid('param').id);
      return c.json({ ok: true }, 200);
    })

    /** Stops syncing with the bank; the account and its transactions stay. */
    .post('/accounts/:id/unlink', zValidator('param', idParam), async (c) =>
      c.json(await repository.unlinkAccount(c.req.valid('param').id), 200),
    )

    /**
     * Gives a newly linked bank account's link to an older copy of it, such as
     * an imported account, so it syncs on from there without duplicates.
     */
    .post(
      '/accounts/:id/move-link',
      zValidator('param', idParam),
      zValidator('json', z.object({ toAccountId: z.string().min(1) })),
      async (c) => {
        const { toAccountId } = c.req.valid('json');
        await repository.moveBankLink(c.req.valid('param').id, toAccountId);
        const { imported } = await bank.syncAccount(toAccountId);
        return c.json({ account: await repository.getAccount(toAccountId), imported }, 200);
      },
    )

    /** Adds a balance adjustment so the account matches what its bank last reported. */
    .post('/accounts/:id/reconcile', zValidator('param', idParam), async (c) =>
      c.json(await repository.reconcileAccount(c.req.valid('param').id, toIsoDate(now())), 200),
    )

    .post('/accounts/:id/sync', zValidator('param', idParam), async (c) => {
      const result = await bank.syncAccount(c.req.valid('param').id);
      const autoBudget = await autoBudgeter.afterSync([result]);
      return c.json({ ...result, ...(autoBudget ? { autoBudget } : {}) }, 200);
    })

    // Transactions

    .get('/transactions', zValidator('query', transactionQuerySchema), async (c) => {
      const { accountId, month, uncategorised, recurringId, tag, potId, categoryId, q, limit, cursor, sort, order } = c.req.valid('query');
      const filter: TransactionFilter = { accountId, month, uncategorised: uncategorised === 'true', recurringId, tag, potId, categoryId };
      const parsed = parseQuery(q ?? '');
      if (!parsed.ok) return c.json({ error: parsed.error.message }, 400);
      if (parsed.query) {
        const [candidates, accounts, categories] = await Promise.all([
          repository.searchable(filter),
          repository.listAccounts(),
          repository.listCategories(),
        ]);
        const names = {
          accounts: new Map(accounts.map((account) => [account.id, account.name])),
          categories: new Map([
            [INCOME_CATEGORY_ID, 'Ready to Assign'],
            [TRANSFER_CATEGORY_ID, 'Transfer'],
            [SPLIT_CATEGORY_ID, 'Split'],
            ...categories.map((category) => [category.id, category.name] as const),
          ]),
        };
        filter.ids = candidates
          .filter((transaction) => matchesQuery(parsed.query, transaction, names))
          .map((transaction) => transaction.id);
      }
      return c.json(await repository.pageTransactions(filter, Number(limit ?? 100), cursor, { sort, order }), 200);
    })

    .get('/reports/spending', zValidator('query', reportQuerySchema), async (c) => {
      const { from, to } = c.req.valid('query');
      return c.json(await repository.spendingReport(from, to), 200);
    })

    /** Money on hand each day ahead, if the budget and schedules play out. */
    .get('/reports/forecast', zValidator('query', forecastQuerySchema), async (c) => {
      const { months, targets } = c.req.valid('query');
      const today = toIsoDate(now());
      const [accounts, input, recurring, matches, recent] = await Promise.all([
        repository.listAccounts(),
        repository.budgetInput(today),
        repository.listRecurring(),
        repository.recurringMatches(),
        repository.budgetChangesSince(`${addMonths(monthOf(today), -1)}-01`),
      ]);
      const opening = accounts.filter((account) => account.onBudget && !account.closed).reduce((sum, account) => sum + account.balance, 0);
      return c.json(forecast({ today, months, opening, recurring, matches, budget: input, targets, recent }), 200);
    })

    // Push notifications, for when a warning on the home page turns red.
    .get('/push/key', (c) => c.json({ publicKey: vapidKeys(deps.authSecret).publicKey }, 200))
    .post('/push/subscriptions', zValidator('json', pushSubscriptionSchema), async (c) => {
      await warnings.subscribe(c.req.valid('json'));
      return c.json({ ok: true }, 201);
    })
    .delete('/push/subscriptions', zValidator('json', pushSubscriptionSchema.pick({ endpoint: true })), async (c) => {
      await warnings.unsubscribe(c.req.valid('json').endpoint);
      return c.json({ ok: true }, 200);
    })

    .get('/tags', async (c) => c.json(await repository.listTags(), 200))

    .get('/payees', async (c) => c.json(await repository.listPayees(), 200))

    /** Gives transactions with any of the payees one name, with rules for the ones to come. */
    .post('/payees/merge', zValidator('json', mergePayeesSchema), async (c) =>
      c.json(await repository.mergePayees(c.req.valid('json')), 200),
    )

    /** Chooses a category for a pending payment, which it keeps when it settles. */
    .put(
      '/pending/:accountId/:importId',
      zValidator('param', z.object({ accountId: z.string().min(1), importId: z.string().min(1) })),
      zValidator('json', pendingCategorySchema),
      async (c) => {
        const { accountId, importId } = c.req.valid('param');
        return c.json(await repository.categorisePending(accountId, importId, c.req.valid('json')), 200);
      },
    )

    /** Card payments the bank hasn't settled yet, newest first. */
    .get('/pending', zValidator('query', z.object({ accountId: z.string().min(1).optional() })), async (c) =>
      c.json(await repository.listPending(c.req.valid('query').accountId), 200),
    )

    // Moving data between copies of the app

    .get('/export', async (c) =>
      c.json(await repository.exportAll(now()), 200, {
        'content-disposition': `attachment; filename="budget-${toIsoDate(now())}.json"`,
      }),
    )

    /** Replaces everything with an export file, sent as JSON or gzipped JSON. */
    .post('/import', async (c) => {
      const raw = Buffer.from(await c.req.arrayBuffer());
      let text: string;
      try {
        text = c.req.header('content-type') === 'application/gzip' ? gunzipSync(raw).toString('utf8') : raw.toString('utf8');
      } catch {
        throw new BadRequestError('The file couldn’t be unpacked. Choose the file the export made.');
      }
      return c.json(await repository.importAll(parseExport(text)), 200);
    })

    .post('/transactions', zValidator('json', createTransactionSchema), async (c) =>
      c.json(await repository.createTransaction(c.req.valid('json')), 201),
    )

    /** A transaction typed in by hand, which waits for the bank's to pair with. */
    .post('/transactions/by-hand', zValidator('json', handEntrySchema), async (c) =>
      c.json(await repository.addByHand(c.req.valid('json')), 201),
    )

    .get('/transactions/awaiting', async (c) => c.json(await repository.awaitingBank(), 200))

    .get('/transactions/:id/pair-options', zValidator('param', idParam), async (c) =>
      c.json(await repository.pairOptions(c.req.valid('param').id), 200),
    )

    .post('/transactions/:id/pair', zValidator('param', idParam), zValidator('json', pairSchema), async (c) => {
      const { bankTransactionId, splits } = c.req.valid('json');
      return c.json(await repository.pair(c.req.valid('param').id, bankTransactionId, splits), 200);
    })

    .get('/transactions/:id/pending-options', zValidator('param', idParam), async (c) =>
      c.json(await repository.pendingPairOptions(c.req.valid('param').id), 200),
    )

    /** Pairs it with a payment the bank hasn't settled yet, which it becomes when it settles. */
    .post('/transactions/:id/pair-pending', zValidator('param', idParam), zValidator('json', pairPendingSchema), async (c) =>
      c.json(await repository.pairWithPending(c.req.valid('param').id, c.req.valid('json')), 200),
    )

    /** Stops it waiting for the bank's, such as for cash the bank will never see. */
    .post('/transactions/:id/keep', zValidator('param', idParam), async (c) =>
      c.json(await repository.keepWithoutBank(c.req.valid('param').id), 200),
    )

    .patch('/transactions/:id', zValidator('param', idParam), zValidator('json', updateTransactionSchema), async (c) =>
      c.json(await repository.updateTransaction(c.req.valid('param').id, c.req.valid('json')), 200),
    )

    .put('/transactions/:id/splits', zValidator('param', idParam), zValidator('json', splitsSchema), async (c) =>
      c.json(await repository.splitTransaction(c.req.valid('param').id, c.req.valid('json').splits), 200),
    )

    .delete('/transactions/:id', zValidator('param', idParam), async (c) => {
      await repository.deleteTransaction(c.req.valid('param').id);
      return c.json({ ok: true }, 200);
    })

    // Rules

    .get('/rules', async (c) => c.json(await repository.listRules(), 200))

    .post('/rules', zValidator('json', ruleSchema), async (c) => c.json(await repository.createRule(c.req.valid('json')), 201))

    .put('/rules/order', zValidator('json', reorderSchema), async (c) =>
      c.json(await repository.reorderRules(c.req.valid('json').ids), 200),
    )

    /** Runs the rules and recurring transactions over transactions that have no category or link yet. */
    .post('/rules/apply', async (c) => c.json(await automation.apply(), 200))

    /** Gives every transaction a rule matches its category, replacing any other it has. */
    .post('/rules/:id/recategorise', async (c) => c.json({ recategorised: await automation.recategorise(c.req.param('id')) }, 200))

    /** Shows which saved transactions some conditions would match. */
    .post('/rules/preview', zValidator('json', previewMatchSchema), async (c) =>
      c.json(await automation.preview(c.req.valid('json').conditions), 200),
    )

    .patch('/rules/:id', zValidator('param', idParam), zValidator('json', updateRuleSchema), async (c) =>
      c.json(await repository.updateRule(c.req.valid('param').id, c.req.valid('json')), 200),
    )

    .delete('/rules/:id', zValidator('param', idParam), async (c) => {
      await repository.deleteRule(c.req.valid('param').id);
      return c.json({ ok: true }, 200);
    })

    // Recurring transactions

    .get('/recurring', async (c) => c.json(await automation.recurringSummaries(), 200))

    /** Payments that repeat but have no schedule yet, newest first. */
    .get('/recurring/suggestions', async (c) => c.json(await automation.suggestions(toIsoDate(now())), 200))

    /** Stops suggesting a schedule for a pattern. */
    .post('/recurring/suggestions/dismiss', zValidator('json', z.object({ key: z.string().min(1).max(500) })), async (c) => {
      await automation.dismissSuggestion(c.req.valid('json').key);
      return c.json({ ok: true }, 200);
    })

    .post('/recurring', zValidator('json', recurringSchema), async (c) => {
      const created = await repository.createRecurring(c.req.valid('json'));
      await automation.relink(created.id);
      return c.json(await recurringSummary(created.id), 201);
    })

    .put('/recurring/order', zValidator('json', reorderSchema), async (c) => {
      await repository.reorderRecurring(c.req.valid('json').ids);
      return c.json(await automation.recurringSummaries(), 200);
    })

    .patch('/recurring/:id', zValidator('param', idParam), zValidator('json', updateRecurringSchema), async (c) => {
      const { id } = c.req.valid('param');
      const changes = c.req.valid('json');
      await repository.updateRecurring(id, changes);
      if (changes.conditions || changes.categoryId || changes.matchFrom !== undefined || changes.endDate !== undefined)
        await automation.relink(id);
      return c.json(await recurringSummary(id), 200);
    })

    .delete('/recurring/:id', zValidator('param', idParam), async (c) => {
      await repository.deleteRecurring(c.req.valid('param').id);
      return c.json({ ok: true }, 200);
    })

    // Pots

    .get('/pots', async (c) => c.json(await pots.status(), 200))

    /** Every pot, for the sidebar, and which of them it leaves out. */
    .get('/pots/all', async (c) => c.json(await pots.list(), 200))

    /** How the home page is laid out, the same on every device. */
    .get('/settings/dashboard', async (c) => c.json(await repository.dashboardLayout(), 200))

    .put('/settings/dashboard', zValidator('json', dashboardLayoutSchema), async (c) =>
      c.json(await repository.setDashboardLayout(c.req.valid('json')), 200),
    )

    .patch('/pots/settings', zValidator('json', potSettingsSchema), async (c) =>
      c.json(await pots.updateSettings(c.req.valid('json')), 200),
    )

    /** Moves money between the account and its pots to match the budget (or, while switched off, says how it would). */
    .post('/pots/sync', async (c) => c.json(await pots.run(), 200))

    // Bank linking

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
      await registerWebhooks(publicUrl(c.req.url, c.req.header('x-forwarded-proto')), 'bank linked');
      return c.json(linked, 200);
    })

    .post('/bank/sync', async (c) => {
      const results = await bank.syncAll();
      const autoBudget = await autoBudgeter.afterSync(results);
      return c.json({ results, ...(autoBudget ? { autoBudget } : {}) }, 200);
    });

  return routes;
}

export type AppType = ReturnType<typeof createApp>;
