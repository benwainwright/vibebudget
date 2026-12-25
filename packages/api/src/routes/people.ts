import { changePasswordSchema, createUserSchema, monzoClientSchema, resetPasswordSchema, updateMeSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono, type MiddlewareHandler } from 'hono';
import { createSessionToken } from '../auth.ts';
import { BadRequestError } from '../errors.ts';
import type { Person } from '../people.ts';
import { type AppDependencies, idParam } from './context.ts';
import { HttpStatus } from '../http-status.ts';

/** What requests carry once the app knows who made them. */
export interface SignedIn {
  Variables: { person: Person };
}

/** The account of whoever's signed in. */
function meRoutes({ people, authSecret }: AppDependencies, now: () => Date) {
  return (
    new Hono<SignedIn>()
      .get('/me', (c) => c.json(people.me(c.get('person')), HttpStatus.Ok))

      .patch('/me', zValidator('json', updateMeSchema), async (c) =>
        c.json(people.me(await people.rename(c.get('person').id, c.req.valid('json').name)), HttpStatus.Ok),
      )

      /** Signs out everywhere else, and gives a session to carry on with here. */
      .post('/me/password', zValidator('json', changePasswordSchema), async (c) => {
        const { current, password } = c.req.valid('json');
        if (!(await people.hasPassword(c.get('person'), current))) throw new BadRequestError('Your current password isn’t right');
        const { id, sessionVersion } = await people.setPassword(c.get('person').id, password);
        return c.json({ token: await createSessionToken({ personId: id, version: sessionVersion }, authSecret, now()) }, HttpStatus.Ok);
      })

      /** The first person's is the one the app is set up with. */
      .put('/me/monzo-client', zValidator('json', monzoClientSchema), async (c) => {
        const person = c.get('person');
        if (people.me(person).ownMonzoClient === null) throw new BadRequestError('Your Monzo client is set with MONZO_CLIENT_ID');
        return c.json(people.me(await people.setMonzoClient(person.id, c.req.valid('json'))), HttpStatus.Ok);
      })
  );
}

/** Everyone who can sign in, for the admin to manage. */
function usersRoutes({ people, ...deps }: AppDependencies, now: () => Date) {
  return (
    new Hono<SignedIn>()
      .get('/users', async (c) => c.json(await people.summaries(), HttpStatus.Ok))

      .post('/users', zValidator('json', createUserSchema), async (c) => {
        const { name, password } = c.req.valid('json');
        const person = await people.add(name, password, now());
        // Made now rather than when they first sign in, so the admin hears of any problem.
        await deps.openBudget(person);
        return c.json(people.summary(person), HttpStatus.Created);
      })

      /** For someone who has forgotten theirs. The admin changes their own from their account, which asks for the current one. */
      .post('/users/:id/password', zValidator('param', idParam), zValidator('json', resetPasswordSchema), async (c) => {
        const { id } = c.req.valid('param');
        if (id === c.get('person').id) throw new BadRequestError('Change your own password from your account');
        await people.setPassword(id, c.req.valid('json').password);
        return c.json({ ok: true }, HttpStatus.Ok);
      })

      .delete('/users/:id', zValidator('param', idParam), async (c) => {
        await people.remove(c.req.valid('param').id);
        return c.json({ ok: true }, HttpStatus.Ok);
      })
  );
}

const requireAdmin: MiddlewareHandler<SignedIn> = async (c, next) => {
  if (!c.get('person').isAdmin) return c.json({ error: 'Only the admin can do this' }, HttpStatus.Forbidden);
  return next();
};

/** Whoever's signed in, and for the admin, everyone who can sign in. */
export function peopleRoutes(deps: AppDependencies, now: () => Date) {
  return new Hono<SignedIn>().route('/', meRoutes(deps, now)).use('/users/*', requireAdmin).route('/', usersRoutes(deps, now));
}
