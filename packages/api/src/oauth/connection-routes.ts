import {
  type ConnectionRequest,
  connectionAnswerSchema,
  connectionRequestSchema,
} from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import type { SignInCheck } from '#src/app/require-sign-in.ts';
import { BadRequestError } from '#src/errors.ts';
import { HttpStatus } from '#src/http-status.ts';
import type { SignedIn } from '#src/routes/people.ts';
import { originOf } from './addresses.ts';
import { type Client, Clients } from './clients.ts';
import { Codes } from './codes.ts';

function clientOf(
  { client_id: clientId, redirect_uri: redirect }: ConnectionRequest,
  authSecret: string,
): Client {
  const client = new Clients(authSecret).find(clientId, redirect);
  if (!client) {
    throw new BadRequestError(
      'This app didn’t ask to connect in a way that can be trusted. Try again from the app.',
    );
  }
  return client;
}

function addressWith(redirect: string, answer: Record<string, string | undefined>): string {
  const url = new URL(redirect);
  for (const [name, value] of Object.entries(answer)) {
    if (value !== undefined) {
      url.searchParams.set(name, value);
    }
  }
  return url.href;
}

export function connectionRoutes({ authSecret, now }: SignInCheck) {
  const codes = new Codes(authSecret, now);
  return new Hono<SignedIn>()
    .get('/oauth/request', zValidator('query', connectionRequestSchema), (request) => {
      const asked = request.req.valid('query');
      const { name } = clientOf(asked, authSecret);
      return request.json({ name, host: new URL(asked.redirect_uri).hostname }, HttpStatus.Ok);
    })

    .post('/oauth/answer', zValidator('json', connectionAnswerSchema), (request) => {
      const { request: asked, allow, canChange } = request.req.valid('json');
      const {
        client_id: clientId,
        redirect_uri: redirect,
        code_challenge: challenge,
        state,
      } = asked;
      const { name: clientName } = clientOf(asked, authSecret);
      const grant = {
        personId: request.get('person').id,
        clientId,
        clientName,
        redirect,
        challenge,
        canChange,
      };
      const answer = allow ? { code: codes.issue(grant) } : { error: 'access_denied' };
      return request.json(
        { address: addressWith(redirect, { ...answer, state, iss: originOf(request) }) },
        HttpStatus.Ok,
      );
    });
}
