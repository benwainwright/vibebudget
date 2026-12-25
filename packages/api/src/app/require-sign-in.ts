import type { Context, MiddlewareHandler } from 'hono';
import { readSessionToken } from '../auth.ts';
import { HttpStatus } from '../http-status.ts';
import type { People, Person } from '../people.ts';
import { ACCESS_TOKEN_PREFIX, accessTokenPerson } from '../repository/index.ts';
import { bearer } from '../routes/context.ts';
import type { SignedIn } from '../routes/people.ts';
import type { OpenBudget } from './open-budgets.ts';

/** An access token is for a budget, not for managing who can use the app. */
const FROM_THE_APP_ONLY = /^\/api\/(access-tokens|users|me)(\/|$)/;

const READING = ['GET', 'HEAD'];

export interface SignInCheck {
  people: People;
  authSecret: string;
  now: () => Date;
  budgetOf: (person: Person) => Promise<OpenBudget>;
}

async function personOfSession(token: string, { people, authSecret }: SignInCheck): Promise<Person | null> {
  const session = await readSessionToken(token, authSecret);
  const person = session && (await people.find(session.personId));
  return person?.sessionVersion === session?.version ? person : null;
}

async function personOfAccessToken(token: string, { people, budgetOf, now }: SignInCheck) {
  const person = await people.find(accessTokenPerson(token));
  if (!person) return null;
  const { repository } = await budgetOf(person);
  const access = await repository.accessTokens.useAccessToken(token, now());
  return access && { person, canChange: access.canChange };
}

/** Why an access token can't be used for a request, or null when it can. */
function accessRefusal({ path, method }: Context['req'], canChange: boolean): string | null {
  if (FROM_THE_APP_ONLY.test(path)) return 'Accounts and access tokens are managed from the app';
  return canChange || READING.includes(method) ? null : 'This access token can only read';
}

const answerNotSignedIn = (c: Context) => c.json({ error: 'Not signed in' }, HttpStatus.Unauthorized);

/** Lets a request through with a session or an access token, which say who it's for. */
export function requireSignIn(check: SignInCheck): MiddlewareHandler<SignedIn> {
  return async (c, next) => {
    const token = bearer(c.req.header('authorization'));
    if (token.startsWith(ACCESS_TOKEN_PREFIX)) {
      const access = await personOfAccessToken(token, check);
      if (!access) return answerNotSignedIn(c);
      const refusal = accessRefusal(c.req, access.canChange);
      if (refusal !== null) return c.json({ error: refusal }, HttpStatus.Forbidden);
      c.set('person', access.person);
      return next();
    }
    const person = await personOfSession(token, check);
    if (!person) return answerNotSignedIn(c);
    c.set('person', person);
    return next();
  };
}
