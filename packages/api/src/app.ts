import { Hono } from 'hono';
import type { BlankEnv, ExtractSchema } from 'hono/types';
import { answerError } from './app/answer-error.ts';
import { answerNotModified } from './app/answer-not-modified.ts';
import type { budgetRoutesFor } from './app/budget-routes.ts';
import { openBudgets } from './app/open-budgets.ts';
import { requireSignIn } from './app/require-sign-in.ts';
import { authRoutes } from './routes/auth.ts';
import { backgroundRoutes } from './routes/background/index.ts';
import type { AppDependencies } from './routes/context.ts';
import { peopleRoutes, type SignedIn } from './routes/people.ts';

export type { AppDependencies } from './routes/context.ts';
export { SIGN_IN_ATTEMPTS, SIGN_IN_WINDOW_MS } from './routes/auth.ts';

export function createApp(deps: AppDependencies) {
  const { people, authSecret } = deps;
  const now = deps.now ?? (() => new Date());
  // Without a deployment's id, as in development, each start of the server counts as a new one.
  const buildId = deps.buildId ?? String(Date.now());
  const budgetOf = openBudgets(deps, now);

  const app = new Hono<SignedIn>().basePath('/api').onError(answerError);
  const account = app
    .route('/', authRoutes(people, authSecret, now))
    .route(
      '/',
      backgroundRoutes(deps, async (person) => (await budgetOf(person)).jobs),
    )
    .use('*', requireSignIn({ people, authSecret, now, budgetOf }))
    .route('/', peopleRoutes(deps, now));
  app.use('*', answerNotModified({ buildId, now, budgetOf }));
  app.all('*', async (c) => (await budgetOf(c.get('person'))).routes.fetch(c.req.raw));
  return account;
}

/** Every route, for the web app's client: those about people, and those about the budget of whoever's signed in. */
export type AppType = Hono<
  BlankEnv,
  ExtractSchema<ReturnType<typeof createApp>> & ExtractSchema<ReturnType<typeof budgetRoutesFor>>,
  '/api'
>;
