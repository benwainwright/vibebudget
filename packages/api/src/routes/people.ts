import { changePasswordSchema, createUserSchema, monzoClientSchema, resetPasswordSchema, updateMeSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { createSessionToken } from '../auth.ts';
import { BadRequestError } from '../errors.ts';
import type { People, Person } from '../people.ts';
import { type AppDependencies, idParam } from './context.ts';

/** What requests carry once the app knows who made them. */
export interface SignedIn {
  Variables: { person: Person };
}

/** Whoever's signed in, and for the admin, everyone who can sign in. */
export function peopleRoutes(deps: AppDependencies, people: People, now: () => Date) {
  return (
    new Hono<SignedIn>()
      .get('/me', (c) => c.json(people.me(c.get('person')), 200))

      .patch('/me', zValidator('json', updateMeSchema), async (c) =>
        c.json(people.me(await people.rename(c.get('person').id, c.req.valid('json').name)), 200),
      )

      /** Signs out everywhere else, and gives a session to carry on with here. */
      .post('/me/password', zValidator('json', changePasswordSchema), async (c) => {
        const { current, password } = c.req.valid('json');
        if (!(await people.hasPassword(c.get('person'), current))) throw new BadRequestError('Your current password isn’t right');
        const { id, sessionVersion } = await people.setPassword(c.get('person').id, password);
        return c.json({ token: await createSessionToken({ personId: id, version: sessionVersion }, deps.authSecret, now()) }, 200);
      })

      /** The first person's is the one the app is set up with. */
      .put('/me/monzo-client', zValidator('json', monzoClientSchema), async (c) => {
        const person = c.get('person');
        if (people.me(person).ownMonzoClient === null) throw new BadRequestError('Your Monzo client is set with MONZO_CLIENT_ID');
        return c.json(people.me(await people.setMonzoClient(person.id, c.req.valid('json'))), 200);
      })

      .use('/users/*', async (c, next) => {
        if (!c.get('person').isAdmin) return c.json({ error: 'Only the admin can do this' }, 403);
        return next();
      })

      .get('/users', async (c) =>
        c.json(
          (await people.list()).map((person) => people.summary(person)),
          200,
        ),
      )

      .post('/users', zValidator('json', createUserSchema), async (c) => {
        const { name, password } = c.req.valid('json');
        const person = await people.add(name, password, now());
        // Made now rather than when they first sign in, so the admin hears of any problem.
        await deps.openBudget(person);
        return c.json(people.summary(person), 201);
      })

      /** For someone who has forgotten theirs. The admin changes their own from their account, which asks for the current one. */
      .post('/users/:id/password', zValidator('param', idParam), zValidator('json', resetPasswordSchema), async (c) => {
        const { id } = c.req.valid('param');
        if (id === c.get('person').id) throw new BadRequestError('Change your own password from your account');
        await people.setPassword(id, c.req.valid('json').password);
        return c.json({ ok: true }, 200);
      })

      .delete('/users/:id', zValidator('param', idParam), async (c) => {
        await people.remove(c.req.valid('param').id);
        return c.json({ ok: true }, 200);
      })
  );
}
