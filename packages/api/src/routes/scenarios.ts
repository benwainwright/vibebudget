import { scenarioSchema, toIsoDate } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { idParam, type AppContext } from './context.ts';

/** "What ifs" to forecast with, each laying changes over the budget. */
export function scenariosRoutes({ repository, now }: AppContext) {
  return (
    new Hono()
      .get('/scenarios', async (c) => c.json(await repository.listScenarios(), 200))

      /** What a scenario is laid over: the budget and schedules as they are today. */
      .get('/scenarios/base', async (c) => {
        const today = toIsoDate(now());
        const [budget, recurring] = await Promise.all([repository.budgetInput(today), repository.listRecurring()]);
        return c.json({ today, budget, recurring }, 200);
      })

      .post('/scenarios', zValidator('json', scenarioSchema), async (c) =>
        c.json(await repository.createScenario(c.req.valid('json')), 201),
      )

      .put('/scenarios/:id', zValidator('param', idParam), zValidator('json', scenarioSchema), async (c) =>
        c.json(await repository.updateScenario(c.req.valid('param').id, c.req.valid('json')), 200),
      )

      .delete('/scenarios/:id', zValidator('param', idParam), async (c) => {
        await repository.deleteScenario(c.req.valid('param').id);
        return c.json({ ok: true }, 200);
      })
  );
}
