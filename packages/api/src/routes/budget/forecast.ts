import { MONTH } from '#src/app/data-etag.ts';
import { declareEtag } from '#src/app/answer-not-modified.ts';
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
import type { Repository } from '#src/repository/repository.ts';
import type { AppContext } from '#src/routes/context.ts';
import { readBudgetData } from './budget-data.ts';

const BUDGETED_MONTHS = 3;

type ForecastQuery = z.infer<typeof forecastQuerySchema>;

function requireWithinReach(to: IsoDate | undefined, today: IsoDate): void {
  if (!hasText(to) || getMonthOf(to) <= addMonths(getMonthOf(today), MAX_FORECAST_MONTHS)) {
    return;
  }
  throw new BadRequestError(`A forecast looks at most ${String(MAX_FORECAST_MONTHS / MONTHS_PER_YEAR)} years ahead`);
}

interface ReadForecastInputInput {
  repository: Repository;
  forecastQuery: ForecastQuery;
  today: IsoDate;
}

async function readForecastInput({
  repository,
  forecastQuery: { months, from, to },
  today,
}: ReadForecastInputInput): Promise<ForecastInput> {
  const month = getMonthOf(today);
  const [accounts, { input, recurring, matches }, recent, budgeted] = await Promise.all([
    repository.accounts.listAccounts(),
    readBudgetData(repository, today),
    repository.accounts.listBudgetChangesSince(`${addMonths(month, -1)}-01`),
    repository.history.listBudgetedSince(addMonths(month, -BUDGETED_MONTHS)),
  ]);
  const between = hasText(from) && hasText(to) ? { from, to } : undefined;
  return { today, months, between, opening: onHand(accounts), recurring, matches, budget: input, recent, budgeted };
}

export function createForecastRoutes({ repository, readToday }: AppContext) {
  return new Hono().get(
    '/reports/forecast',
    declareEtag(async (request) => {
      const hasScenario = new URL(request.url).searchParams.has('scenario');
      return [
        readToday(),
        await repository.copies.listRevisions([...MONTH, 'budget_moves', 'auto_budget_runs', ...(hasScenario ? ['scenarios'] : [])]),
      ];
    }),
    zValidator('query', forecastQuerySchema),
    async (request) => {
      const query = request.req.valid('query');
      const today = readToday();
      requireWithinReach(query.to, today);
      const [scenario, real] = await Promise.all([
        hasText(query.scenario) ? repository.scenarios.getScenario(query.scenario) : null,
        readForecastInput({ repository, forecastQuery: query, today }),
      ]);
      return request.json(
        computeForecast(scenario ? applyScenario({ input: real, overlay: scenario.overlay, today }) : real),
        HttpStatus.Ok,
      );
    },
  );
}
