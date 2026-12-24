import { REVALIDATE_CACHE_CONTROL, isRevalidated, toIsoDate } from '@budget/core';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { Automation } from './automation.ts';
import { isValidSessionToken } from './auth.ts';
import { WEBHOOK_PATH } from './monzo/provider.ts';
import { ApprovalPendingError, BadRequestError, NotFoundError, ReconnectRequiredError } from './errors.ts';
import { EnableBankingError } from './enablebanking/client.ts';
import { MonzoError } from './monzo/client.ts';
import { GoCardlessError } from './gocardless/client.ts';
import { AutoBudgeter } from './auto-budget.ts';
import { PotSync } from './pot-sync.ts';
import { Warnings, webPushSender } from './warnings.ts';
import { type AppContext, type AppDependencies, bearer } from './routes/context.ts';
import { authRoutes } from './routes/auth.ts';
import { bankRoutes } from './routes/bank.ts';
import { budgetRoutes } from './routes/budget.ts';
import { categoriesRoutes } from './routes/categories.ts';
import { accountsRoutes } from './routes/accounts.ts';
import { transactionsRoutes } from './routes/transactions.ts';
import { pushRoutes } from './routes/push.ts';
import { dataRoutes } from './routes/data.ts';
import { rulesRoutes } from './routes/rules.ts';
import { schedulesRoutes } from './routes/schedules.ts';
import { potsRoutes } from './routes/pots.ts';
import { historyRoutes } from './routes/history.ts';
import { scenariosRoutes } from './routes/scenarios.ts';
import { accessTokenRoutes } from './routes/access-tokens.ts';
import { ACCESS_TOKEN_PREFIX } from './repository/index.ts';

export type { AppDependencies } from './routes/context.ts';
export { SIGN_IN_ATTEMPTS, SIGN_IN_WINDOW_MS } from './routes/auth.ts';

export function createApp(deps: AppDependencies) {
  const { repository, bank } = deps;
  const now = deps.now ?? (() => new Date());
  // Without a deployment's id, as in development, each start of the server counts as a new one.
  const buildId = deps.buildId ?? String(Date.now());
  const automation = new Automation(repository);
  const pots = new PotSync(repository, bank, now);
  const warnings = new Warnings(repository, now, deps.sendPush ?? webPushSender(deps.authSecret));
  const autoBudgeter = new AutoBudgeter(repository, pots, now, warnings);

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

  // Everything except signing in, health checks, the cron jobs and bank webhooks needs a session or an access token.
  app.use('*', async (c, next) => {
    const path = c.req.path;
    if (path === '/api/health' || path === '/api/auth/login' || path.startsWith('/api/cron/') || path.startsWith(WEBHOOK_PATH)) {
      return next();
    }
    const token = bearer(c.req.header('authorization'));
    if (token.startsWith(ACCESS_TOKEN_PREFIX)) {
      const access = await repository.useAccessToken(token, now());
      if (!access) return c.json({ error: 'Not signed in' }, 401);
      // A token can't make or revoke tokens, and one that can only read can't change anything.
      if (path.startsWith('/api/access-tokens')) return c.json({ error: 'Access tokens are managed from the app' }, 403);
      if (!access.canChange && c.req.method !== 'GET' && c.req.method !== 'HEAD') {
        return c.json({ error: 'This access token can only read' }, 403);
      }
      return next();
    }
    if (!(await isValidSessionToken(token, deps.authSecret))) {
      return c.json({ error: 'Not signed in' }, 401);
    }
    return next();
  });

  // The home page's data can be kept by the browser, which checks with each request that nothing has
  // changed since: if not, the answer is "not modified" and its data isn't read from the database.
  app.use('*', async (c, next) => {
    if (c.req.method !== 'GET' || !isRevalidated(c.req.path)) return next();
    const etag = `W/"${buildId}.${await repository.dataVersion()}.${toIsoDate(now())}"`;
    const headers = { etag, 'cache-control': REVALIDATE_CACHE_CONTROL };
    if (c.req.header('if-none-match') === etag) return c.body(null, 304, headers);
    await next();
    if (c.res.status === 200) for (const [name, value] of Object.entries(headers)) c.res.headers.set(name, value);
  });

  const context: AppContext = { deps, repository, bank, now, automation, pots, autoBudgeter, warnings };
  return app
    .route('/', authRoutes(context))
    .route('/', bankRoutes(context))
    .route('/', budgetRoutes(context))
    .route('/', categoriesRoutes(context))
    .route('/', accountsRoutes(context))
    .route('/', transactionsRoutes(context))
    .route('/', pushRoutes(context))
    .route('/', dataRoutes(context))
    .route('/', rulesRoutes(context))
    .route('/', accessTokenRoutes(context))
    .route('/', schedulesRoutes(context))
    .route('/', potsRoutes(context))
    .route('/', historyRoutes(context))
    .route('/', scenariosRoutes(context));
}

export type AppType = ReturnType<typeof createApp>;
