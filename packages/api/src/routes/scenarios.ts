import { scenarioSchema, toIsoDate } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { idParam, type AppContext } from './context.ts';
import { HttpStatus } from '../http-status.ts';

/** "What ifs" to forecast with, each laying changes over the budget. */
export function scenariosRoutes({ repository, now }: AppContext) {
  return (
    new Hono()
      .get('/scenarios', async (c) => c.json(await repository.scenarios.listScenarios(), HttpStatus.Ok))

      /** What a scenario is laid over: the budget and schedules as they are today. */
      .get('/scenarios/base', async (c) => {
        const today = toIsoDate(now());
        const [budget, recurring] = await Promise.all([repository.budget.budgetInput(today), repository.schedules.listRecurring()]);
        return c.json({ today, budget, recurring }, HttpStatus.Ok);
      })

      .post('/scenarios', zValidator('json', scenarioSchema), async (c) =>
        c.json(await repository.scenarios.createScenario(c.req.valid('json')), HttpStatus.Created),
      )

      .put('/scenarios/:id', zValidator('param', idParam), zValidator('json', scenarioSchema), async (c) =>
        c.json(await repository.scenarios.updateScenario(c.req.valid('param').id, c.req.valid('json')), HttpStatus.Ok),
      )

      .delete('/scenarios/:id', zValidator('param', idParam), async (c) => {
        await repository.scenarios.deleteScenario(c.req.valid('param').id);
        return c.json({ ok: true }, HttpStatus.Ok);
      })
  );
}
