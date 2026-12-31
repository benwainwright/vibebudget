import { requireEtag } from './answer-not-modified.ts';
import { Hono } from 'hono';
import { createAccessTokenRoutes } from '#src/routes/access-tokens.ts';
import { createAccountsRoutes } from '#src/routes/accounts/accounts-routes.ts';
import { createBankRoutes } from '#src/routes/bank.ts';
import { createBudgetRoutes } from '#src/routes/budget/budget-routes.ts';
import { createCategoriesRoutes } from '#src/routes/categories.ts';
import type { AppContext } from '#src/routes/context.ts';
import { createDataRoutes } from '#src/routes/data.ts';
import { createHistoryRoutes } from '#src/routes/history.ts';
import { createNotificationsRoutes } from '#src/routes/notifications.ts';
import { createPotsRoutes } from '#src/routes/pots.ts';
import { createPushRoutes } from '#src/routes/push.ts';
import { createRulesRoutes } from '#src/routes/rules.ts';
import { createScenariosRoutes } from '#src/routes/scenarios.ts';
import { createSchedulesRoutes } from '#src/routes/schedules/schedules-routes.ts';
import { createTransactionsRoutes } from '#src/routes/transactions/transactions-routes.ts';

export function createBudgetRoutesFor(context: AppContext) {
  return new Hono()
    .basePath('/api')
    .use(requireEtag(context.deps.buildId, context.person.id))
    .route('/', createBankRoutes(context))
    .route('/', createBudgetRoutes(context))
    .route('/', createCategoriesRoutes(context))
    .route('/', createAccountsRoutes(context))
    .route('/', createTransactionsRoutes(context))
    .route('/', createPushRoutes(context))
    .route('/', createNotificationsRoutes(context))
    .route('/', createDataRoutes(context))
    .route('/', createRulesRoutes(context))
    .route('/', createAccessTokenRoutes(context))
    .route('/', createSchedulesRoutes(context))
    .route('/', createPotsRoutes(context))
    .route('/', createHistoryRoutes(context))
    .route('/', createScenariosRoutes(context));
}
