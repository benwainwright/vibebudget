import { Hono } from 'hono';
import type { BlankEnv, ExtractSchema } from 'hono/types';
import { answerError } from './app/answer-error.ts';
import { answerNotModified } from './app/answer-not-modified.ts';
import type { budgetRoutesFor } from './app/budget-routes.ts';
import { changeOnce } from './app/change-once.ts';
import { openBudgets } from './app/open-budgets.ts';
import { requireSignIn } from './app/require-sign-in.ts';
import { mcpRoutes } from './mcp/mcp-routes.ts';
import { connectionRoutes } from './oauth/connection-routes.ts';
import { discoveryRoutes } from './oauth/discovery-routes.ts';
import { oauthRoutes } from './oauth/oauth-routes.ts';
import { authRoutes } from './routes/auth.ts';
import { backgroundRoutes } from './routes/background/background-routes.ts';
import type { AppDependencies } from './routes/context.ts';
import { peopleRoutes, type SignedIn } from './routes/people.ts';

export type { AppDependencies } from './routes/context.ts';
export { SIGN_IN_ATTEMPTS, SIGN_IN_WINDOW_MS } from './routes/auth.ts';

export function createApp(dependencies: AppDependencies) {
  const { people, authSecret } = dependencies;
  const now = dependencies.now ?? (() => new Date());
  const buildId = dependencies.buildId ?? String(Date.now());
  const budgetOf = openBudgets(dependencies, now);

  const site = new Hono<SignedIn>().route('/', discoveryRoutes());
  const app = site.basePath('/api').onError(answerError);
  const oauth = { people, authSecret, now, budgetOf };
  app.route(
    '/',
    mcpRoutes({ people, authSecret, now, budgetOf, callApi: (request) => app.fetch(request) }),
  );
  const account = app
    .route('/', authRoutes({ people, authSecret, now }))
    .route('/', oauthRoutes(oauth))
    .route(
      '/',
      backgroundRoutes(dependencies, async (person) => {
        const { jobs } = await budgetOf(person);
        return jobs;
      }),
    )
    .use('*', requireSignIn({ people, authSecret, now, budgetOf }))
    .route('/', connectionRoutes(oauth))
    .route('/', peopleRoutes(dependencies, now));
  app.use('*', answerNotModified({ buildId, now, budgetOf }));
  app.use('*', changeOnce({ now, budgetOf }));
  app.all('*', async (request) => {
    const { routes } = await budgetOf(request.get('person'));
    return routes.fetch(request.req.raw);
  });
  return account;
}

export type AppType = Hono<
  BlankEnv,
  ExtractSchema<ReturnType<typeof createApp>> & ExtractSchema<ReturnType<typeof budgetRoutesFor>>,
  '/api'
>;
