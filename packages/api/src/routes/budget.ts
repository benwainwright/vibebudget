import {
  applyScenario,
  assignSchema,
  formatMoney,
  INCOME_CATEGORY_ID,
  computeBudget,
  withScheduled,
  payPeriod,
  RECENT_COUNT,
  billsAtRisk,
  billsDue,
  upcomingPayments,
  type Dashboard,
  moveMoneySchema,
  dashboardLayoutSchema,
  targetSchema,
  snoozeSchema,
  toIsoDate,
  addMonths,
  monthOf,
  reportQuerySchema,
  reportActivityQuerySchema,
  forecastQuerySchema,
  MAX_FORECAST_MONTHS,
  forecast,
} from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { BadRequestError } from '../errors.ts';
import { type AppContext, idParam, monthParam } from './context.ts';

const autoBudgetSeenSchema = z.object({ startedAt: z.iso.datetime() });

/** How far back to look for the days money was budgeted. What's older has mostly been spent or put away. */
const BUDGETED_MONTHS = 3;

/** The budget, the home page and reports. */
export function budgetRoutes({ repository, now, autoBudgeter }: AppContext) {
  return (
    new Hono()
      .get('/budget/:month', zValidator('param', monthParam), async (c) => {
        const today = toIsoDate(now());
        const [input, recurring, matches] = await Promise.all([
          repository.budgetInput(today),
          repository.listRecurring(),
          repository.recurringMatches(),
        ]);
        return c.json(
          withScheduled(
            computeBudget(input, c.req.valid('param').month, monthOf(today)),
            recurring,
            matches,
            today,
            payPeriod(recurring, today),
          ),
          200,
        );
      })

      /** The home page: bills this pay period that their categories can't cover, what's left to categorise, and the latest transactions. */
      .get('/dashboard', async (c) => {
        const today = toIsoDate(now());
        const [input, recurring, matches, toCategorise, recent] = await Promise.all([
          repository.budgetInput(today),
          repository.listRecurring(),
          repository.recurringMatches(),
          repository.toCategorise(monthOf(today)),
          repository.recentTransactions(RECENT_COUNT, today),
        ]);
        const period = payPeriod(recurring, today);
        const thisMonth = computeBudget(input, monthOf(today));
        const later = computeBudget(input, monthOf(period.to), monthOf(today));
        const dashboard: Dashboard = {
          period,
          billsAtRisk: billsAtRisk(thisMonth, recurring, matches, period, today, later),
          billsDue: billsDue(thisMonth, recurring, matches, period, today, later),
          upcoming: upcomingPayments(recurring, matches, today),
          toCategorise,
          recent,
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
          const { amount } = c.req.valid('json');
          const before = await repository.getAssigned(month, id);
          const assignment = await repository.assign(month, id, amount);
          await repository.recordBudgetMove(month, 'assign', [[id, amount - before]], now());
          return c.json(assignment, 200);
        },
      )

      /** The transactions a category's activity in a month is made of. */
      .get('/budget/:month/categories/:id/activity', zValidator('param', monthParam.extend(idParam.shape)), async (c) => {
        const { month, id } = c.req.valid('param');
        return c.json(await repository.categoryActivity(month, id, toIsoDate(now())), 200);
      })

      /** Assigns Ready to Assign to scheduled payments and targets, one pay period at a time. */
      .post('/budget/auto', async (c) => c.json(await autoBudgeter.run(), 200))

      /** The most recent runs of auto budget, what each did and why, and whether one is running now. */
      .get('/budget/auto/runs', async (c) => c.json(await autoBudgeter.recent(), 200))

      /** Notes that you've seen what auto budget did, up to the run started at `startedAt`. */
      .post('/budget/auto/runs/seen', zValidator('json', autoBudgetSeenSchema), async (c) => {
        await autoBudgeter.markSeen(c.req.valid('json').startedAt);
        return c.json({ ok: true }, 200);
      })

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

      /** Resets a month's own target, going back to the one from an earlier month. */
      .delete('/budget/:month/categories/:id/target', zValidator('param', monthParam.extend(idParam.shape)), async (c) => {
        const { month, id } = c.req.valid('param');
        await repository.resetTarget(month, id);
        return c.json({ ok: true }, 200);
      })

      /** Snoozes a category's target in just this month, or wakes it again. */
      .put(
        '/budget/:month/categories/:id/target/snooze',
        zValidator('param', monthParam.extend(idParam.shape)),
        zValidator('json', snoozeSchema),
        async (c) => {
          const { month, id } = c.req.valid('param');
          await repository.snoozeTarget(month, id, c.req.valid('json').snoozed);
          return c.json({ ok: true }, 200);
        },
      )

      .post('/budget/:month/reset', zValidator('param', monthParam), async (c) => {
        const { month } = c.req.valid('param');
        const assigned = (await repository.listAssignments()).filter((assignment) => assignment.month === month);
        await repository.clearAssignments(month);
        const changes = assigned.map(({ categoryId, amount }) => [categoryId, -amount] as const);
        await repository.recordBudgetMove(month, 'reset assigned', changes, now());
        return c.json({ ok: true }, 200);
      })

      /**
       * Leaves every category with exactly nothing available: what it hasn't
       * spent goes back to Ready to Assign, and what it overspent comes out of
       * it, even if that takes Ready to Assign below nothing. Leftovers from
       * earlier months come back too, so a category can end up with less than
       * nothing assigned.
       */
      .post('/budget/:month/reset-available', zValidator('param', monthParam), async (c) => {
        const month = c.req.valid('param').month;
        const budget = computeBudget(await repository.budgetInput(toIsoDate(now())), month);
        const lines = budget.groups.flatMap((group) => group.categories).filter((line) => line.available !== 0);
        for (const line of lines) await repository.assign(month, line.id, line.assigned - line.available);
        const changes = lines.map((line) => [line.id, -line.available] as const);
        await repository.recordBudgetMove(month, 'reset available', changes, now());
        return c.json({ ok: true }, 200);
      })

      .post('/budget/:month/move', zValidator('param', monthParam), zValidator('json', moveMoneySchema), async (c) => {
        const { fromCategoryId, toCategoryId, amount } = c.req.valid('json');
        const month = c.req.valid('param').month;
        // Only money that's there can move: a category's available money, or Ready to Assign.
        const budget = computeBudget(await repository.budgetInput(toIsoDate(now())), month);
        const from = budget.groups.flatMap((group) => group.categories).find((line) => line.id === fromCategoryId);
        const [name, has] =
          fromCategoryId === INCOME_CATEGORY_ID ? ['Ready to Assign', budget.readyToAssign] : [from?.name, from?.available];
        if (has !== undefined && amount > has) {
          throw new BadRequestError(`${name} only has ${formatMoney(Math.max(has, 0))} to move`);
        }
        await repository.moveMoney(month, fromCategoryId, toCategoryId, amount);
        const sides = [[fromCategoryId, -amount] as const, [toCategoryId, amount] as const];
        await repository.recordBudgetMove(month, 'move', sides, now());
        return c.json({ ok: true }, 200);
      })

      .get('/reports/spending', zValidator('query', reportQuerySchema), async (c) => {
        const { from, to } = c.req.valid('query');
        return c.json(await repository.spendingReport(from, to), 200);
      })

      /** The transactions behind amounts in the spending report, newest first. */
      .get('/reports/spending/activity', zValidator('query', reportActivityQuerySchema), async (c) =>
        c.json(await repository.reportActivity(c.req.valid('query')), 200),
      )

      /** What went to each payee, the most first. */
      .get('/reports/payees', zValidator('query', reportQuerySchema), async (c) => {
        const { from, to } = c.req.valid('query');
        return c.json(await repository.payeeReport(from, to), 200);
      })

      /** Money on hand each day ahead, if the budget and schedules play out, as they are or as a scenario has them. */
      .get('/reports/forecast', zValidator('query', forecastQuerySchema), async (c) => {
        const { months, from, to, scenario: scenarioId } = c.req.valid('query');
        const today = toIsoDate(now());
        if (to && monthOf(to) > addMonths(monthOf(today), MAX_FORECAST_MONTHS)) {
          throw new BadRequestError(`A forecast looks at most ${MAX_FORECAST_MONTHS / 12} years ahead`);
        }
        const between = from && to ? { from, to } : undefined;
        const [scenario, accounts, input, recurring, matches, recent, budgeted] = await Promise.all([
          scenarioId ? repository.getScenario(scenarioId) : null,
          repository.listAccounts(),
          repository.budgetInput(today),
          repository.listRecurring(),
          repository.recurringMatches(),
          repository.budgetChangesSince(`${addMonths(monthOf(today), -1)}-01`),
          repository.budgetedSince(addMonths(monthOf(today), -BUDGETED_MONTHS)),
        ]);
        const opening = accounts
          .filter((account) => account.onBudget && !account.closed)
          .reduce((sum, account) => sum + account.balance, 0);
        const real = { today, months, between, opening, recurring, matches, budget: input, recent, budgeted };
        return c.json(forecast(scenario ? applyScenario(real, scenario.overlay, today) : real), 200);
      })

      /** How the home page is laid out, the same on every device. */
      .get('/settings/dashboard', async (c) => c.json(await repository.dashboardLayout(), 200))

      .put('/settings/dashboard', zValidator('json', dashboardLayoutSchema), async (c) =>
        c.json(await repository.setDashboardLayout(c.req.valid('json')), 200),
      )
  );
}
