import { type Context, Hono } from 'hono';
import { z } from 'zod';
import type { SignInCheck } from '#src/app/require-sign-in.ts';
import { HttpStatus } from '#src/http-status.ts';
import { Clients, registrationSchema } from './clients.ts';
import { type CodeExchange, Codes } from './codes.ts';

const GRANT_TYPE = 'authorization_code';

const exchangeSchema = z.object({
  code: z.string(),
  code_verifier: z.string(),
  client_id: z.string(),
  redirect_uri: z.string().optional(),
});

interface OAuthProblem {
  error: string;
  error_description: string;
}

const refuse = (request: Context, problem: OAuthProblem) =>
  request.json(problem, HttpStatus.BadRequest);

async function bodyOf(request: Context): Promise<unknown> {
  try {
    return await request.req.json();
  } catch {
    return null;
  }
}

async function accessFor(
  exchange: CodeExchange,
  { people, authSecret, now, budgetOf }: SignInCheck,
) {
  const grant = new Codes(authSecret, now).open(exchange);
  if (!grant) {
    return null;
  }
  const { personId, clientName: name, canChange, tokenId } = grant;
  const person = await people.find(personId);
  if (!person) {
    return null;
  }
  const { repository } = await budgetOf(person);
  return repository.accessTokens.createAccessTokenOnce({
    input: { name, canChange },
    now: now(),
    personId,
    tokenId,
  });
}

const registerRoutes = ({ authSecret }: SignInCheck) =>
  new Hono().post('/oauth/register', async (request) => {
    const { data } = registrationSchema.safeParse(await bodyOf(request));
    if (!data) {
      return refuse(request, {
        error: 'invalid_redirect_uri',
        error_description: 'Only Claude, and apps on the person’s own device, can connect',
      });
    }
    const { clientId, client } = new Clients(authSecret).register(data);
    const registered = {
      client_id: clientId,
      client_name: client.name,
      redirect_uris: client.redirects,
      grant_types: [GRANT_TYPE],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    };
    return request.json(registered, HttpStatus.Created);
  });

const tokenRoutes = (check: SignInCheck) =>
  new Hono().post('/oauth/token', async (request) => {
    request.header('Cache-Control', 'no-store');
    const form = await request.req.parseBody();
    if (form['grant_type'] !== GRANT_TYPE) {
      return refuse(request, {
        error: 'unsupported_grant_type',
        error_description: `Only ${GRANT_TYPE} works here`,
      });
    }
    const { data } = exchangeSchema.safeParse(form);
    if (!data) {
      return refuse(request, {
        error: 'invalid_request',
        error_description: 'code, code_verifier and client_id are needed',
      });
    }
    const access = await accessFor(data, check);
    return access
      ? request.json({ access_token: access.token, token_type: 'Bearer' }, HttpStatus.Ok)
      : refuse(request, {
          error: 'invalid_grant',
          error_description: 'This code isn’t right, was used already or ran out',
        });
  });

export const oauthRoutes = (check: SignInCheck) =>
  new Hono().route('/', registerRoutes(check)).route('/', tokenRoutes(check));
