import { REVALIDATE_CACHE_CONTROL, isRevalidated, toIsoDate } from '@budget/core';
import { type Context, Hono } from 'hono';
import type { BlankEnv, ExtractSchema } from 'hono/types';
import { HTTPException } from 'hono/http-exception';
import { Automation } from './automation.ts';
import { readSessionToken } from './auth.ts';
import { bankJobs } from './bank-jobs.ts';
import { ApprovalPendingError, BadRequestError, NotFoundError, ReconnectRequiredError } from './errors.ts';
import { EnableBankingError } from './enablebanking/client.ts';
import { MonzoError } from './monzo/client.ts';
import { GoCardlessError } from './gocardless/client.ts';
import { AutoBudgeter } from './auto-budget.ts';
import { PotSync } from './pot-sync.ts';
import { Warnings, webPushSender } from './warnings.ts';
import type { Person } from './people.ts';
import { type AppContext, type AppDependencies, bearer } from './routes/context.ts';
import { backgroundRoutes } from './routes/background.ts';
import { peopleRoutes, type SignedIn } from './routes/people.ts';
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
import { ACCESS_TOKEN_PREFIX, accessTokenPerson } from './repository/index.ts';

export type { AppDependencies } from './routes/context.ts';
export { SIGN_IN_ATTEMPTS, SIGN_IN_WINDOW_MS } from './routes/auth.ts';

/** Everything to do with one person's budget, once the app knows it's them. */
function budgetRoutesFor(context: AppContext) {
  return new Hono()
    .basePath('/api')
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

/** Says what went wrong, for a person to read. */
function answerError(error: Error, c: Context) {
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
}

/** An access token is for a budget, not for managing who can use the app. */
const FROM_THE_APP_ONLY = /^\/api\/(access-tokens|users|me)(\/|$)/;

export function createApp(deps: AppDependencies) {
  const { people } = deps;
  const now = deps.now ?? (() => new Date());
  // Without a deployment's id, as in development, each start of the server counts as a new one.
  const buildId = deps.buildId ?? String(Date.now());
  const sendPush = deps.sendPush ?? webPushSender(deps.authSecret);

  const open = async (person: Person) => {
    const { repository, bank } = await deps.openBudget(person);
    const pots = new PotSync(repository, bank, now);
    const warnings = new Warnings(repository, now, sendPush);
    const context = {
      deps,
      person,
      repository,
      bank,
      now,
      automation: new Automation(repository),
      pots,
      autoBudgeter: new AutoBudgeter(repository, pots, now, warnings),
      warnings,
    };
    const jobs = bankJobs(context);
    return { repository, jobs, routes: budgetRoutesFor({ ...context, jobs }).onError(answerError) };
  };

  /** Budgets already open, and the Monzo client each was opened with: it's opened again when that changes. */
  const opened = new Map<string, { monzoClient: string | null; budget: ReturnType<typeof open> }>();
  const budgetOf = (person: Person) => {
    const known = opened.get(person.id);
    if (known?.monzoClient === person.monzoClient) return known.budget;
    const budget = open(person);
    opened.set(person.id, { monzoClient: person.monzoClient, budget });
    // One that couldn't be opened is tried again with the next request.
    budget.catch(() => opened.delete(person.id));
    return budget;
  };

  const app = new Hono<SignedIn>().basePath('/api').onError(answerError);
  const account = app
    .route('/', authRoutes(people, deps.authSecret, now))
    .route(
      '/',
      backgroundRoutes(deps, people, async (person) => (await budgetOf(person)).jobs),
    )

    // Everything after this needs a session or an access token, which say who it's for.
    .use('*', async (c, next) => {
      const path = c.req.path;
      const token = bearer(c.req.header('authorization'));
      const refused = () => c.json({ error: 'Not signed in' }, 401);
      if (token.startsWith(ACCESS_TOKEN_PREFIX)) {
        const person = await people.find(accessTokenPerson(token));
        const access = person && (await (await budgetOf(person)).repository.useAccessToken(token, now()));
        if (!access) return refused();
        // A token can't make or revoke tokens, and one that can only read can't change anything.
        if (FROM_THE_APP_ONLY.test(path)) return c.json({ error: 'Accounts and access tokens are managed from the app' }, 403);
        if (!access.canChange && c.req.method !== 'GET' && c.req.method !== 'HEAD') {
          return c.json({ error: 'This access token can only read' }, 403);
        }
        c.set('person', person);
        return next();
      }
      const session = await readSessionToken(token, deps.authSecret);
      const person = session && (await people.find(session.personId));
      if (!person || person.sessionVersion !== session.version) return refused();
      c.set('person', person);
      return next();
    })

    .route('/', peopleRoutes(deps, people, now));

  // The home page's data can be kept by the browser, which checks with each request that nothing has
  // changed since: if not, the answer is "not modified" and its data isn't read from the database.
  app.use('*', async (c, next) => {
    if (c.req.method !== 'GET' || !isRevalidated(c.req.path)) return next();
    const { repository } = await budgetOf(c.get('person'));
    // Says whose it is, as two people can use the same browser.
    const etag = `W/"${buildId}.${c.get('person').id}.${await repository.dataVersion()}.${toIsoDate(now())}"`;
    const headers = { etag, 'cache-control': REVALIDATE_CACHE_CONTROL, vary: 'authorization' };
    if (c.req.header('if-none-match') === etag) return c.body(null, 304, headers);
    await next();
    if (c.res.status === 200) for (const [name, value] of Object.entries(headers)) c.res.headers.set(name, value);
  });
  app.all('*', async (c) => (await budgetOf(c.get('person'))).routes.fetch(c.req.raw));

  return account;
}

/** Every route, for the web app's client: those about people, and those about the budget of whoever's signed in. */
export type AppType = Hono<
  BlankEnv,
  ExtractSchema<ReturnType<typeof createApp>> & ExtractSchema<ReturnType<typeof budgetRoutesFor>>,
  '/api'
>;
