import { required, hasText } from '@budget/core';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { HttpStatus } from '#src/http-status.ts';
import type { MockSignIn } from './mock-sign-in.ts';

function answerSignIn(context: Context, signIn: MockSignIn): URL {
  const redirect = new URL(required(context.req.query('redirect_uri')));
  redirect.searchParams.set('state', required(context.req.query('state')));
  if (hasText(context.req.query('deny'))) {
    redirect.searchParams.set('error', 'access_denied');
    redirect.searchParams.set('error_description', 'You declined access in Monzo');
  } else {
    redirect.searchParams.set('code', signIn.newCode());
  }
  return redirect;
}

export function signInRoutes(signIn: MockSignIn) {
  return new Hono()
    .get('/auth', (context) => context.redirect(answerSignIn(context, signIn).href))

    .post('/oauth2/token', async (context) => {
      const form = await context.req.parseBody<Record<string, string>>();
      const isNew = form['grant_type'] === 'authorization_code';
      const issued = isNew ? signIn.exchange(form['code']) : signIn.refresh(form['refresh_token']);
      return issued
        ? context.json(issued, HttpStatus.Ok)
        : context.json(
            { code: 'bad_request.invalid_grant', message: 'Invalid grant' },
            HttpStatus.BadRequest,
          );
    });
}

export const requireAccess =
  (signIn: MockSignIn): MiddlewareHandler =>
  async (context, next) => {
    const access = signIn.accessOf(context.req.header('authorization'));
    if (!access) {
      return context.json(
        { code: 'unauthorized.bad_access_token', message: 'Invalid access token' },
        HttpStatus.Unauthorized,
      );
    }
    if (!access.isExpired && access.isApproved) {
      return next();
    }
    access.isApproved = true;
    return context.json(
      {
        code: 'forbidden.insufficient_permissions',
        message: 'Access forbidden due to insufficient permissions',
      },
      HttpStatus.Forbidden,
    );
  };
