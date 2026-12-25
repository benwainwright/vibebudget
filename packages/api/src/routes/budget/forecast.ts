import {
  MAX_FORECAST_MONTHS,
  MONTHS_PER_YEAR,
  addMonths,
  applyScenario,
  forecast,
  forecastQuerySchema,
  monthOf,
  onHand,
  toIsoDate,
  type ForecastInput,
  type IsoDate,
} from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import type { z } from 'zod';
import { BadRequestError } from '../../errors.ts';
import { HttpStatus } from '../../http-status.ts';
import type { Repository } from '../../repository/index.ts';
import type { AppContext } from '../context.ts';
import { readBudgetData } from './budget-data.ts';

/** How far back to look for the days money was budgeted. What's older has mostly been spent or put away. */
const BUDGETED_MONTHS = 3;

type ForecastQuery = z.infer<typeof forecastQuerySchema>;

function requireWithinReach(to: IsoDate | undefined, today: IsoDate): void {
  if (!to || monthOf(to) <= addMonths(monthOf(today), MAX_FORECAST_MONTHS)) return;
  throw new BadRequestError(`A forecast looks at most ${String(MAX_FORECAST_MONTHS / MONTHS_PER_YEAR)} years ahead`);
}

async function readForecastInput(repository: Repository, { months, from, to }: ForecastQuery, today: IsoDate): Promise<ForecastInput> {
  const month = monthOf(today);
  const [accounts, { input, recurring, matches }, recent, budgeted] = await Promise.all([
    repository.accounts.listAccounts(),
    readBudgetData(repository, today),
    repository.accounts.budgetChangesSince(`${addMonths(month, -1)}-01`),
    repository.history.budgetedSince(addMonths(month, -BUDGETED_MONTHS)),
  ]);
  const between = from && to ? { from, to } : undefined;
  return { today, months, between, opening: onHand(accounts), recurring, matches, budget: input, recent, budgeted };
}

/** Money on hand each day ahead, if the budget and schedules play out, as they are or as a scenario has them. */
export function forecastRoutes({ repository, now }: AppContext) {
  return new Hono().get('/reports/forecast', zValidator('query', forecastQuerySchema), async (c) => {
    const query = c.req.valid('query');
    const today = toIsoDate(now());
    requireWithinReach(query.to, today);
    const [scenario, real] = await Promise.all([
      query.scenario ? repository.scenarios.getScenario(query.scenario) : null,
      readForecastInput(repository, query, today),
    ]);
    return c.json(forecast(scenario ? applyScenario(real, scenario.overlay, today) : real), HttpStatus.Ok);
  });
}
