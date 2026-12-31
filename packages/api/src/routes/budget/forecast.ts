import {
  MAX_FORECAST_MONTHS,
  MONTHS_PER_YEAR,
  addMonths,
  applyScenario,
  computeForecast,
  forecastQuerySchema,
  getMonthOf,
  onHand,
  type ForecastInput,
  type IsoDate,
  hasText,
} from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import type { z } from 'zod';
import { BadRequestError } from '#src/errors.ts';
import { HttpStatus } from '#src/http-status.ts';
import type { Access } from '#src/data/with-data.ts';
import type { AppContext } from '#src/routes/context.ts';
import { BUDGET_READS, readBudgetData } from '#src/budget-month/budget-data.ts';

const BUDGETED_MONTHS = 3;
const FORECAST_READS = [...BUDGET_READS, 'accounts.listAccounts', 'accounts.listBudgetChangesSince', 'history.listBudgetedSince'] as const;

type ForecastQuery = z.infer<typeof forecastQuerySchema>;

function requireWithinReach(to: IsoDate | undefined, today: IsoDate): void {
  if (!hasText(to) || getMonthOf(to) <= addMonths(getMonthOf(today), MAX_FORECAST_MONTHS)) {
    return;
  }
  throw new BadRequestError(`A forecast looks at most ${String(MAX_FORECAST_MONTHS / MONTHS_PER_YEAR)} years ahead`);
}

interface ReadForecastInputInput {
  data: Access<(typeof FORECAST_READS)[number]>;
  forecastQuery: ForecastQuery;
  today: IsoDate;
}

async function readForecastInput({ data, forecastQuery: { months, from, to }, today }: ReadForecastInputInput): Promise<ForecastInput> {
  const month = getMonthOf(today);
  const [accounts, { input, recurring, matches }, recent, budgeted] = await Promise.all([
    data.accounts.listAccounts(),
    readBudgetData(data, today),
    data.accounts.listBudgetChangesSince(`${addMonths(month, -1)}-01`),
    data.history.listBudgetedSince(addMonths(month, -BUDGETED_MONTHS)),
  ]);
  const between = hasText(from) && hasText(to) ? { from, to } : undefined;
  return { today, months, between, opening: onHand(accounts), recurring, matches, budget: input, recent, budgeted };
}

export function createForecastRoutes({ withData, readToday }: AppContext) {
  return new Hono().get(
    '/reports/forecast',
    withData({
      read: FORECAST_READS,
      readWhen: { reads: ['scenarios.getScenario'], isNeeded: (context) => context.req.query('scenario') !== undefined },
      addToEtag: readToday,
    }),
    zValidator('query', forecastQuerySchema),
    async (request) => {
      const query = request.req.valid('query');
      const today = readToday();
      requireWithinReach(query.to, today);
      const [scenario, real] = await Promise.all([
        hasText(query.scenario) ? request.var.data.scenarios.getScenario(query.scenario) : null,
        readForecastInput({ data: request.var.data, forecastQuery: query, today }),
      ]);
      return request.json(
        computeForecast(scenario ? applyScenario({ input: real, overlay: scenario.overlay, today }) : real),
        HttpStatus.Ok,
      );
    },
  );
}
