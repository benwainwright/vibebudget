import type { Context, MiddlewareHandler } from 'hono';
import { readSessionToken } from '#src/auth.ts';
import { HttpStatus } from '#src/http-status.ts';
import type { People, Person } from '#src/people.ts';
import { ACCESS_TOKEN_PREFIX, getAccessTokenPersonId } from '#src/repository/access-tokens.ts';
import { readBearer } from '#src/routes/context.ts';
import type { SignedIn } from '#src/routes/people.ts';
import type { OpenBudget } from './open-budgets.ts';

const FROM_THE_APP_ONLY = /^\/api\/(access-tokens|oauth|users|me)(\/|$)/;

const READING = new Set(['GET', 'HEAD']);

export interface SignInCheck {
  people: People;
  authSecret: string;
  now: () => Date;
  budgetOf: (person: Person) => Promise<OpenBudget>;
}

async function findSessionPerson(token: string, { people, authSecret }: SignInCheck): Promise<Person | null> {
  const session = await readSessionToken(token, authSecret);
  const person = session && (await people.findPerson(session.personId));
  return person?.sessionVersion === session?.version ? person : null;
}

export interface Access {
  person: Person;
  canChange: boolean;
}

export async function findAccessTokenPerson(
  token: string,
  { people, budgetOf, now }: Omit<SignInCheck, 'authSecret'>,
): Promise<Access | null> {
  const person = await people.findPerson(getAccessTokenPersonId(token));
  if (!person) {
    return null;
  }
  const { repository } = await budgetOf(person);
  const access = await repository.accessTokens.useAccessToken(token, now());
  return access && { person, canChange: access.canChange };
}

function findAccessRefusal({ path, method }: Context['req'], canChange: boolean): string | null {
  if (FROM_THE_APP_ONLY.test(path)) {
    return 'Accounts and access tokens are managed from the app';
  }
  return canChange || READING.has(method) ? null : 'This access token can only read';
}

const answerNotSignedIn = (request: Context) => request.json({ error: 'Not signed in' }, HttpStatus.Unauthorized);

export function requireSignIn(check: SignInCheck): MiddlewareHandler<SignedIn> {
  return async (request, next) => {
    const token = readBearer(request.req.header('authorization'));
    if (token.startsWith(ACCESS_TOKEN_PREFIX)) {
      const access = await findAccessTokenPerson(token, check);
      if (!access) {
        return answerNotSignedIn(request);
      }
      const refusal = findAccessRefusal(request.req, access.canChange);
      if (refusal !== null) {
        return request.json({ error: refusal }, HttpStatus.Forbidden);
      }
      request.set('person', access.person);
      return next();
    }
    const person = await findSessionPerson(token, check);
    if (!person) {
      return answerNotSignedIn(request);
    }
    request.set('person', person);
    return next();
  };
}
