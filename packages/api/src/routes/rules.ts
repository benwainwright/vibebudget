import { previewMatchSchema, reorderSchema, ruleSchema, updateRuleSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, idParam } from './context.ts';
import { HttpStatus } from '../http-status.ts';

/** Running rules over transactions already saved. */
function applyRuleRoutes({ automation }: AppContext) {
  return (
    new Hono()
      /** Runs the rules and recurring transactions over transactions that have no category or link yet. */
      .post('/rules/apply', async (c) => c.json(await automation.apply(), HttpStatus.Ok))

      /** Gives every transaction a rule matches its category, replacing any other it has. */
      .post('/rules/:id/recategorise', async (c) =>
        c.json({ recategorised: await automation.recategorise(c.req.param('id')) }, HttpStatus.Ok),
      )

      /** Shows which saved transactions a query would match. */
      .post('/rules/preview', zValidator('json', previewMatchSchema), async (c) =>
        c.json(await automation.preview(c.req.valid('json').query), HttpStatus.Ok),
      )
  );
}

/** Rules. */
export function rulesRoutes(context: AppContext) {
  const { repository } = context;
  return new Hono()
    .route('/', applyRuleRoutes(context))

    .get('/rules', async (c) => c.json(await repository.rules.listRules(), HttpStatus.Ok))

    .post('/rules', zValidator('json', ruleSchema), async (c) =>
      c.json(await repository.rules.createRule(c.req.valid('json')), HttpStatus.Created),
    )

    .put('/rules/order', zValidator('json', reorderSchema), async (c) =>
      c.json(await repository.rules.reorderRules(c.req.valid('json').ids), HttpStatus.Ok),
    )

    .patch('/rules/:id', zValidator('param', idParam), zValidator('json', updateRuleSchema), async (c) =>
      c.json(await repository.rules.updateRule(c.req.valid('param').id, c.req.valid('json')), HttpStatus.Ok),
    )

    .delete('/rules/:id', zValidator('param', idParam), async (c) => {
      await repository.rules.deleteRule(c.req.valid('param').id);
      return c.json({ ok: true }, HttpStatus.Ok);
    });
}
