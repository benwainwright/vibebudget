import { declareResponseEtag } from '#src/app/answer-not-modified.ts';
import { changePasswordSchema, newUserSchema, monzoClientSchema, resetPasswordSchema, updateMeSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono, type MiddlewareHandler } from 'hono';
import { createSessionToken } from '#src/auth.ts';
import { BadRequestError } from '#src/errors.ts';
import { summariseUser, type Person } from '#src/people.ts';
import { type AppDependencies, idParameter } from './context.ts';
import { HttpStatus } from '#src/http-status.ts';

export interface SignedIn {
  Variables: { person: Person };
}

function createMeRoutes({ people, authSecret }: AppDependencies, now: () => Date) {
  return new Hono<SignedIn>()
    .get('/me', declareResponseEtag, (request) => request.json(people.describeMe(request.get('person')), HttpStatus.Ok))

    .patch('/me', zValidator('json', updateMeSchema), async (request) => {
      const renamed = await people.rename(request.get('person').id, request.req.valid('json').name);
      return request.json(people.describeMe(renamed), HttpStatus.Ok);
    })

    .post('/me/password', zValidator('json', changePasswordSchema), async (request) => {
      const { current, password } = request.req.valid('json');
      if (!(await people.hasPassword(request.get('person'), current))) {
        throw new BadRequestError('Your current password isn’t right');
      }
      const { id, sessionVersion } = await people.setPassword(request.get('person').id, password);
      return request.json(
        { token: await createSessionToken({ session: { personId: id, version: sessionVersion }, secret: authSecret, now: now() }) },
        HttpStatus.Ok,
      );
    })

    .put('/me/monzo-client', zValidator('json', monzoClientSchema), async (request) => {
      const person = request.get('person');
      if (people.describeMe(person).ownMonzoClient === null) {
        throw new BadRequestError('Your Monzo client is set with MONZO_CLIENT_ID');
      }
      const changed = await people.setMonzoClient(person.id, request.req.valid('json'));
      return request.json(people.describeMe(changed), HttpStatus.Ok);
    });
}

function createUsersRoutes({ people, ...dependencies }: AppDependencies, now: () => Date) {
  return new Hono<SignedIn>()
    .get('/users', declareResponseEtag, async (request) => request.json(await people.listSummaries(), HttpStatus.Ok))

    .post('/users', zValidator('json', newUserSchema), async (request) => {
      const { name, password } = request.req.valid('json');
      const person = await people.add({ name, password, now: now() });
      await dependencies.openBudget(person);
      return request.json(summariseUser(person), HttpStatus.Created);
    })

    .post('/users/:id/password', zValidator('param', idParameter), zValidator('json', resetPasswordSchema), async (request) => {
      const { id } = request.req.valid('param');
      if (id === request.get('person').id) {
        throw new BadRequestError('Change your own password from your account');
      }
      await people.setPassword(id, request.req.valid('json').password);
      return request.json({ ok: true }, HttpStatus.Ok);
    })

    .delete('/users/:id', zValidator('param', idParameter), async (request) => {
      await people.remove(request.req.valid('param').id);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}

const requireAdmin: MiddlewareHandler<SignedIn> = async (request, next) =>
  request.get('person').isAdmin ? next() : request.json({ error: 'Only the admin can do this' }, HttpStatus.Forbidden);

export function createPeopleRoutes(dependencies: AppDependencies, now: () => Date) {
  return new Hono<SignedIn>()
    .route('/', createMeRoutes(dependencies, now))
    .use('/users/*', requireAdmin)
    .route('/', createUsersRoutes(dependencies, now));
}
