import {
  RECENT_COUNT,
  billsAtRisk,
  billsDue,
  computeBudget,
  dashboardLayoutSchema,
  monthOf,
  payPeriod,
  toIsoDate,
  upcomingPayments,
  type Dashboard,
  type IsoDate,
} from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HttpStatus } from '../../http-status.ts';
import type { Repository } from '../../repository/index.ts';
import type { AppContext } from '../context.ts';
import { readBudgetData } from './budget-data.ts';

/** Bills this pay period that their categories can't cover, what's left to categorise, and the latest transactions. */
async function readDashboard(repository: Repository, today: IsoDate): Promise<Dashboard> {
  const month = monthOf(today);
  const [{ input, recurring, matches }, toCategorise, recent] = await Promise.all([
    readBudgetData(repository, today),
    repository.transactions.toCategorise(month),
    repository.transactions.recentTransactions(RECENT_COUNT, today),
  ]);
  const period = payPeriod(recurring, today);
  const thisMonth = computeBudget(input, month);
  const later = computeBudget(input, monthOf(period.to), month);
  return {
    period,
    billsAtRisk: billsAtRisk(thisMonth, recurring, matches, period, today, later),
    billsDue: billsDue(thisMonth, recurring, matches, period, today, later),
    upcoming: upcomingPayments(recurring, matches, today),
    toCategorise,
    recent,
    month,
  };
}

/** The home page, and how it's laid out, the same on every device. */
export function dashboardRoutes({ repository, now }: AppContext) {
  return new Hono()
    .get('/dashboard', async (c) => c.json(await readDashboard(repository, toIsoDate(now())), HttpStatus.Ok))

    .get('/settings/dashboard', async (c) => c.json(await repository.settings.dashboardLayout(), HttpStatus.Ok))

    .put('/settings/dashboard', zValidator('json', dashboardLayoutSchema), async (c) =>
      c.json(await repository.settings.setDashboardLayout(c.req.valid('json')), HttpStatus.Ok),
    );
}
