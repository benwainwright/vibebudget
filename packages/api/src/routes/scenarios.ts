import { scenarioSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { idParameter, type AppContext } from './context.ts';
import { HttpStatus } from '#src/http-status.ts';

function createScenarioChangeRoutes({ withData }: AppContext) {
  return new Hono()
    .post('/scenarios', withData({ write: ['scenarios'] }), zValidator('json', scenarioSchema), async (request) =>
      request.json(await request.var.data.scenarios.createScenario(request.req.valid('json')), HttpStatus.Created),
    )

    .put(
      '/scenarios/:id',
      withData({ write: ['scenarios'] }),
      zValidator('param', idParameter),
      zValidator('json', scenarioSchema),
      async (request) =>
        request.json(
          await request.var.data.scenarios.updateScenario(request.req.valid('param').id, request.req.valid('json')),
          HttpStatus.Ok,
        ),
    )

    .delete('/scenarios/:id', withData({ write: ['scenarios'] }), zValidator('param', idParameter), async (request) => {
      await request.var.data.scenarios.deleteScenario(request.req.valid('param').id);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}

export function createScenariosRoutes(context: AppContext) {
  const { withData, readToday } = context;
  return new Hono()
    .get('/scenarios', withData({ read: ['scenarios.listScenarios'] }), async (request) =>
      request.json(await request.var.data.scenarios.listScenarios(), HttpStatus.Ok),
    )

    .get(
      '/scenarios/base',
      withData({ read: ['budget.readBudgetInput', 'schedules.listRecurring'], addToEtag: readToday }),
      async (request) => {
        const today = readToday();
        const [budget, recurring] = await Promise.all([
          request.var.data.budget.readBudgetInput(today),
          request.var.data.schedules.listRecurring(),
        ]);
        return request.json({ today, budget, recurring }, HttpStatus.Ok);
      },
    )

    .route('/', createScenarioChangeRoutes(context));
}
