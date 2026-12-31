import { Hono } from 'hono';
import type { BlankEnv, ExtractSchema } from 'hono/types';
import { answerError } from './app/answer-error.ts';
import { requireEtag } from './app/answer-not-modified.ts';
import type { createBudgetRoutesFor } from './app/budget-routes.ts';
import { changeOnce } from './app/change-once.ts';
import { openBudgets } from './app/open-budgets.ts';
import { requireSignIn } from './app/require-sign-in.ts';
import { createMcpRoutes } from './mcp/mcp-routes.ts';
import { createConnectionRoutes } from './oauth/connection-routes.ts';
import { createDiscoveryRoutes } from './oauth/discovery-routes.ts';
import { createOauthRoutes } from './oauth/oauth-routes.ts';
import { createAuthRoutes } from './routes/auth.ts';
import { createBackgroundRoutes } from './routes/background/background-routes.ts';
import type { AppDependencies } from './routes/context.ts';
import { createPeopleRoutes, type SignedIn } from './routes/people.ts';

export type { AppDependencies } from './routes/context.ts';
export { SIGN_IN_ATTEMPTS, SIGN_IN_WINDOW_MS } from './routes/auth.ts';

export function createApp(dependencies: AppDependencies) {
  const { people, authSecret } = dependencies;
  const readNow = dependencies.now ?? (() => new Date());
  const openBudget = openBudgets(dependencies, readNow);

  const site = new Hono<SignedIn>().use(requireEtag(dependencies.buildId)).route('/', createDiscoveryRoutes());
  const app = site.basePath('/api').onError(answerError);
  const oauth = { people, authSecret, now: readNow, budgetOf: openBudget };
  app.route('/', createMcpRoutes({ people, authSecret, now: readNow, budgetOf: openBudget, callApi: (request) => app.fetch(request) }));
  const account = app
    .route('/', createAuthRoutes({ people, authSecret, now: readNow }))
    .route('/', createOauthRoutes(oauth))
    .route(
      '/',
      createBackgroundRoutes(dependencies, async (person) => {
        const { jobs } = await openBudget(person);
        return jobs;
      }),
    )
    .use('*', requireSignIn({ people, authSecret, now: readNow, budgetOf: openBudget }))
    .route('/', createConnectionRoutes(oauth))
    .route('/', createPeopleRoutes(dependencies, readNow));
  app.use('*', changeOnce({ now: readNow, budgetOf: openBudget }));
  app.all('*', async (request) => {
    const { routes } = await openBudget(request.get('person'));
    return routes.fetch(request.req.raw);
  });
  return account;
}

export type AppType = Hono<
  BlankEnv,
  ExtractSchema<ReturnType<typeof createApp>> & ExtractSchema<ReturnType<typeof createBudgetRoutesFor>>,
  '/api'
>;
