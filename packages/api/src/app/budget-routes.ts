import { Hono } from 'hono';
import { accessTokenRoutes } from '../routes/access-tokens.ts';
import { accountsRoutes } from '../routes/accounts/index.ts';
import { bankRoutes } from '../routes/bank.ts';
import { budgetRoutes } from '../routes/budget/index.ts';
import { categoriesRoutes } from '../routes/categories.ts';
import type { AppContext } from '../routes/context.ts';
import { dataRoutes } from '../routes/data.ts';
import { historyRoutes } from '../routes/history.ts';
import { potsRoutes } from '../routes/pots.ts';
import { pushRoutes } from '../routes/push.ts';
import { rulesRoutes } from '../routes/rules.ts';
import { scenariosRoutes } from '../routes/scenarios.ts';
import { schedulesRoutes } from '../routes/schedules/index.ts';
import { transactionsRoutes } from '../routes/transactions/index.ts';

/** Everything to do with one person's budget, once the app knows it's them. */
export function budgetRoutesFor(context: AppContext) {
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
