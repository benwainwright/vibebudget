import { previewMatchSchema, reorderSchema, ruleSchema, updateRuleSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, idParameter } from './context.ts';
import { HttpStatus } from '#src/http-status.ts';

export const newRuleSchema = ruleSchema.safeExtend({ before: idParameter.shape.id.nullable().default(null) });

function applyRuleRoutes({ automation }: AppContext) {
  return new Hono()
    .post('/rules/apply', async (request) => request.json(await automation.apply(), HttpStatus.Ok))

    .post('/rules/:id/recategorise', async (request) =>
      request.json({ recategorised: await automation.recategorise(request.req.param('id')) }, HttpStatus.Ok),
    )

    .post('/rules/preview', zValidator('json', previewMatchSchema), async (request) =>
      request.json(await automation.preview(request.req.valid('json').query), HttpStatus.Ok),
    );
}

export function createRulesRoutes(context: AppContext) {
  const { withData } = context;
  return new Hono()
    .route('/', applyRuleRoutes(context))

    .get('/rules', withData({ read: ['rules.listRules'] }), async (request) =>
      request.json(await request.var.data.rules.listRules(), HttpStatus.Ok),
    )

    .post('/rules', withData({ write: ['rules'] }), zValidator('json', newRuleSchema), async (request) => {
      const { before, ...rule } = request.req.valid('json');
      return request.json(await request.var.data.rules.createRuleBefore(rule, before), HttpStatus.Created);
    })

    .put('/rules/order', withData({ write: ['rules'] }), zValidator('json', reorderSchema), async (request) =>
      request.json(await request.var.data.rules.reorderRules(request.req.valid('json').ids), HttpStatus.Ok),
    )

    .patch(
      '/rules/:id',
      withData({ write: ['rules'] }),
      zValidator('param', idParameter),
      zValidator('json', updateRuleSchema),
      async (request) =>
        request.json(await request.var.data.rules.updateRule(request.req.valid('param').id, request.req.valid('json')), HttpStatus.Ok),
    )

    .delete('/rules/:id', withData({ write: ['rules'] }), zValidator('param', idParameter), async (request) => {
      await request.var.data.rules.deleteRule(request.req.valid('param').id);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}
