import { previewMatchSchema, reorderSchema, ruleSchema, updateRuleSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, idParameter } from './context.ts';
import { HttpStatus } from '#src/http-status.ts';

function applyRuleRoutes({ automation }: AppContext) {
  return new Hono()
    .post('/rules/apply', async (request) => request.json(await automation.apply(), HttpStatus.Ok))

    .post('/rules/:id/recategorise', async (request) =>
      request.json(
        { recategorised: await automation.recategorise(request.req.param('id')) },
        HttpStatus.Ok,
      ),
    )

    .post('/rules/preview', zValidator('json', previewMatchSchema), async (request) =>
      request.json(await automation.preview(request.req.valid('json').query), HttpStatus.Ok),
    );
}

export function rulesRoutes(context: AppContext) {
  const { repository } = context;
  return new Hono()
    .route('/', applyRuleRoutes(context))

    .get('/rules', async (request) =>
      request.json(await repository.rules.listRules(), HttpStatus.Ok),
    )

    .post('/rules', zValidator('json', ruleSchema), async (request) =>
      request.json(
        await repository.rules.createRule(request.req.valid('json')),
        HttpStatus.Created,
      ),
    )

    .put('/rules/order', zValidator('json', reorderSchema), async (request) =>
      request.json(
        await repository.rules.reorderRules(request.req.valid('json').ids),
        HttpStatus.Ok,
      ),
    )

    .patch(
      '/rules/:id',
      zValidator('param', idParameter),
      zValidator('json', updateRuleSchema),
      async (request) =>
        request.json(
          await repository.rules.updateRule(
            request.req.valid('param').id,
            request.req.valid('json'),
          ),
          HttpStatus.Ok,
        ),
    )

    .delete('/rules/:id', zValidator('param', idParameter), async (request) => {
      await repository.rules.deleteRule(request.req.valid('param').id);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}
