import { previewMatchSchema, reorderSchema, ruleSchema, updateRuleSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, idParam } from './context.ts';

/** Rules. */
export function rulesRoutes({ repository, automation }: AppContext) {
  return (
    new Hono()
      .get('/rules', async (c) => c.json(await repository.listRules(), 200))

      .post('/rules', zValidator('json', ruleSchema), async (c) => c.json(await repository.createRule(c.req.valid('json')), 201))

      .put('/rules/order', zValidator('json', reorderSchema), async (c) =>
        c.json(await repository.reorderRules(c.req.valid('json').ids), 200),
      )

      /** Runs the rules and recurring transactions over transactions that have no category or link yet. */
      .post('/rules/apply', async (c) => c.json(await automation.apply(), 200))

      /** Gives every transaction a rule matches its category, replacing any other it has. */
      .post('/rules/:id/recategorise', async (c) => c.json({ recategorised: await automation.recategorise(c.req.param('id')) }, 200))

      /** Shows which saved transactions a query would match. */
      .post('/rules/preview', zValidator('json', previewMatchSchema), async (c) =>
        c.json(await automation.preview(c.req.valid('json').query), 200),
      )

      .patch('/rules/:id', zValidator('param', idParam), zValidator('json', updateRuleSchema), async (c) =>
        c.json(await repository.updateRule(c.req.valid('param').id, c.req.valid('json')), 200),
      )

      .delete('/rules/:id', zValidator('param', idParam), async (c) => {
        await repository.deleteRule(c.req.valid('param').id);
        return c.json({ ok: true }, 200);
      })
  );
}
