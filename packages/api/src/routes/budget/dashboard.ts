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
import type { Access } from '#src/data/with-data.ts';
import type { AppContext } from '#src/routes/context.ts';
import { BUDGET_READS, readBudgetData } from '#src/budget-month/budget-data.ts';

const DASHBOARD_READS = [...BUDGET_READS, 'transactions.toCategorise', 'transactions.listRecentTransactions'] as const;

async function readDashboard(data: Access<(typeof DASHBOARD_READS)[number]>, today: IsoDate): Promise<Dashboard> {
  const month = getMonthOf(today);
  const [{ input, recurring, matches }, toCategorise, recent] = await Promise.all([
    readBudgetData(data, today),
    data.transactions.toCategorise(month),
    data.transactions.listRecentTransactions(RECENT_COUNT, today),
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

export function createDashboardRoutes({ withData, readToday: today }: AppContext) {
  return new Hono()
    .get('/dashboard', withData({ read: DASHBOARD_READS, addToEtag: today }), async (request) =>
      request.json(await readDashboard(request.var.data, today()), HttpStatus.Ok),
    )

    .get('/settings/dashboard', withData({ read: ['settings.getDashboardLayout'] }), async (request) =>
      request.json(await request.var.data.settings.getDashboardLayout(), HttpStatus.Ok),
    )

    .put('/settings/dashboard', withData({ write: ['settings'] }), zValidator('json', dashboardLayoutSchema), async (request) =>
      request.json(await request.var.data.settings.setDashboardLayout(request.req.valid('json')), HttpStatus.Ok),
    );
}
