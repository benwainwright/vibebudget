import { requireEtag } from './answer-not-modified.ts';
import { Hono } from 'hono';
import { accessTokenRoutes } from '#src/routes/access-tokens.ts';
import { accountsRoutes } from '#src/routes/accounts/accounts-routes.ts';
import { bankRoutes } from '#src/routes/bank.ts';
import { budgetRoutes } from '#src/routes/budget/budget-routes.ts';
import { categoriesRoutes } from '#src/routes/categories.ts';
import type { AppContext } from '#src/routes/context.ts';
import { dataRoutes } from '#src/routes/data.ts';
import { historyRoutes } from '#src/routes/history.ts';
import { notificationsRoutes } from '#src/routes/notifications.ts';
import { potsRoutes } from '#src/routes/pots.ts';
import { pushRoutes } from '#src/routes/push.ts';
import { rulesRoutes } from '#src/routes/rules.ts';
import { scenariosRoutes } from '#src/routes/scenarios.ts';
import { schedulesRoutes } from '#src/routes/schedules/schedules-routes.ts';
import { transactionsRoutes } from '#src/routes/transactions/transactions-routes.ts';

export function budgetRoutesFor(context: AppContext) {
  return new Hono()
    .basePath('/api')
    .use(requireEtag(context.deps.buildId, context.person.id))
    .route('/', bankRoutes(context))
    .route('/', budgetRoutes(context))
    .route('/', categoriesRoutes(context))
    .route('/', accountsRoutes(context))
    .route('/', transactionsRoutes(context))
    .route('/', pushRoutes(context))
    .route('/', notificationsRoutes(context))
    .route('/', dataRoutes(context))
    .route('/', rulesRoutes(context))
    .route('/', accessTokenRoutes(context))
    .route('/', schedulesRoutes(context))
    .route('/', potsRoutes(context))
    .route('/', historyRoutes(context))
    .route('/', scenariosRoutes(context));
}
