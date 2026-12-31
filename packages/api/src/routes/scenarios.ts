import { BUDGET, SCHEDULES, declareDataEtag } from '#src/app/data-etag.ts';
import { scenarioSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { idParameter, type AppContext } from './context.ts';
import { HttpStatus } from '#src/http-status.ts';

export function createScenariosRoutes({ repository, readToday }: AppContext) {
  return new Hono()
    .get('/scenarios', declareDataEtag(repository, { sources: ['scenarios'] }), async (request) =>
      request.json(await repository.scenarios.listScenarios(), HttpStatus.Ok),
    )

    .get('/scenarios/base', declareDataEtag(repository, { sources: [...BUDGET, ...SCHEDULES], today: readToday }), async (request) => {
      const today = readToday();
      const [budget, recurring] = await Promise.all([repository.budget.readBudgetInput(today), repository.schedules.listRecurring()]);
      return request.json({ today, budget, recurring }, HttpStatus.Ok);
    })

    .post('/scenarios', zValidator('json', scenarioSchema), async (request) =>
      request.json(await repository.scenarios.createScenario(request.req.valid('json')), HttpStatus.Created),
    )

    .put('/scenarios/:id', zValidator('param', idParameter), zValidator('json', scenarioSchema), async (request) =>
      request.json(await repository.scenarios.updateScenario(request.req.valid('param').id, request.req.valid('json')), HttpStatus.Ok),
    )

    .delete('/scenarios/:id', zValidator('param', idParameter), async (request) => {
      await repository.scenarios.deleteScenario(request.req.valid('param').id);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}
