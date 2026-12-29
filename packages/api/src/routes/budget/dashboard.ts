import { MONTH, dataEtag } from '#src/app/data-etag.ts';
import {
  RECENT_COUNT,
  billsAtRisk,
  billsDue,
  computeBudget,
  dashboardLayoutSchema,
  monthOf,
  payPeriod,
  upcomingPayments,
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
  const month = monthOf(today);
  const [{ input, recurring, matches }, toCategorise, recent] = await Promise.all([
    readBudgetData(repository, today),
    repository.transactions.toCategorise(month),
    repository.transactions.recentTransactions(RECENT_COUNT, today),
  ]);
  const period = payPeriod(recurring, today);
  const thisMonth = computeBudget({ input, month });
  const later = computeBudget({ input, month: monthOf(period.to), current: month });
  return {
    period,
    billsAtRisk: billsAtRisk({ budget: thisMonth, recurring, matches, period, today, later }),
    billsDue: billsDue({ budget: thisMonth, recurring, matches, period, today, later }),
    upcoming: upcomingPayments({ recurring, matches, today }),
    toCategorise,
    recent,
    month,
  };
}

export function dashboardRoutes({ repository, today }: AppContext) {
  return new Hono()
    .get('/dashboard', dataEtag(repository, { sources: MONTH, today }), async (request) =>
      request.json(await readDashboard(repository, today()), HttpStatus.Ok),
    )

    .get('/settings/dashboard', dataEtag(repository, { sources: ['settings', 'dashboard'] }), async (request) =>
      request.json(await repository.settings.dashboardLayout(), HttpStatus.Ok),
    )

    .put('/settings/dashboard', zValidator('json', dashboardLayoutSchema), async (request) =>
      request.json(await repository.settings.setDashboardLayout(request.req.valid('json')), HttpStatus.Ok),
    );
}
