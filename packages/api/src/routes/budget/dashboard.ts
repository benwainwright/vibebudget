import { MONTH, declareDataEtag } from '#src/app/data-etag.ts';
import {
  RECENT_COUNT,
  listBillsAtRisk,
  listBillsDue,
  computeBudget,
  dashboardLayoutSchema,
  getMonthOf,
  payPeriod,
  listUpcomingPayments,
  type Dashboard,
  type IsoDate,
} from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HttpStatus } from '#src/http-status.ts';
import type { Repository } from '#src/repository/repository.ts';
import type { AppContext } from '#src/routes/context.ts';
import { readBudgetData } from './budget-data.ts';

async function readDashboard(repository: Repository, today: IsoDate): Promise<Dashboard> {
  const month = getMonthOf(today);
  const [{ input, recurring, matches }, toCategorise, recent] = await Promise.all([
    readBudgetData(repository, today),
    repository.transactions.toCategorise(month),
    repository.transactions.listRecentTransactions(RECENT_COUNT, today),
  ]);
  const period = payPeriod(recurring, today);
  const thisMonth = computeBudget({ input, month });
  const later = computeBudget({ input, month: getMonthOf(period.to), current: month });
  return {
    period,
    billsAtRisk: listBillsAtRisk({ budget: thisMonth, recurring, matches, period, today, later }),
    billsDue: listBillsDue({ budget: thisMonth, recurring, matches, period, today, later }),
    upcoming: listUpcomingPayments({ recurring, matches, today }),
    toCategorise,
    recent,
    month,
  };
}

export function createDashboardRoutes({ repository, readToday: today }: AppContext) {
  return new Hono()
    .get('/dashboard', declareDataEtag(repository, { sources: MONTH, today }), async (request) =>
      request.json(await readDashboard(repository, today()), HttpStatus.Ok),
    )

    .get('/settings/dashboard', declareDataEtag(repository, { sources: ['settings', 'dashboard'] }), async (request) =>
      request.json(await repository.settings.getDashboardLayout(), HttpStatus.Ok),
    )

    .put('/settings/dashboard', zValidator('json', dashboardLayoutSchema), async (request) =>
      request.json(await repository.settings.setDashboardLayout(request.req.valid('json')), HttpStatus.Ok),
    );
}
