import { type AccessToken, definedOnly } from '@budget/core';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CODE_LASTS_MS } from '#src/oauth/codes.ts';
import { textContaining } from '#test/support/matchers.ts';
import { connectMcp, MCP_ADDRESS } from '#test/support/mcp-client.ts';
import { NOW } from '#test/support/now.ts';
import { add, testApp } from '#test/support/people-fixtures.ts';

const CLAUDE = 'https://claude.ai/api/mcp/auth_callback';
const VERIFIER = 'a-verifier-that-only-the-app-knows-until-it-asks';
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');

const post = async (path: string, init: RequestInit) => {
  const response = await testApp.app.request(path, { method: 'POST', ...init });
  return {
    status: response.status,
    headers: response.headers,
    body: (await response.json()) as Record<string, string>,
  };
};

const register = (body: unknown) => post('/api/oauth/register', { body: JSON.stringify(body) });

const exchange = (form: Record<string, string>) =>
  post('/api/oauth/token', { body: new URLSearchParams(form) });

async function asked(name = 'Claude') {
  const { body } = await register({ redirect_uris: [CLAUDE], client_name: name });
  return {
    response_type: 'code',
    client_id: String(body['client_id']),
    redirect_uri: CLAUDE,
    code_challenge: CHALLENGE,
    code_challenge_method: 'S256',
    state: 'keep-me',
  } as const;
}

type Asked = Omit<Awaited<ReturnType<typeof asked>>, 'state' | 'redirect_uri'> & {
  redirect_uri: string;
  state?: string;
};

async function answered(
  request: Asked,
  { allow = true, canChange = true, call = testApp.call } = {},
) {
  const { address } = await call.body('POST', '/oauth/answer', { request, allow, canChange });
  return new URL(address);
}

const formFor = (request: Asked, address: URL) => ({
  grant_type: 'authorization_code',
  code: String(address.searchParams.get('code')),
  code_verifier: VERIFIER,
  client_id: request.client_id,
  redirect_uri: request.redirect_uri,
});

describe('finding how to connect', () => {
  it('leads from the MCP server to the sign-in', async () => {
    const refused = await testApp.app.request(MCP_ADDRESS, {
      method: 'POST',
      headers: { 'x-forwarded-proto': 'https' },
    });
    const challenge =
      'Bearer resource_metadata="https://localhost/.well-known/oauth-protected-resource/api/mcp"';
    expect(refused.headers.get('www-authenticate')).toBe(challenge);
    for (const path of [
      '/.well-known/oauth-protected-resource',
      '/.well-known/oauth-protected-resource/api/mcp',
    ]) {
      const response = await testApp.app.request(path);
      expect(await response.json()).toMatchObject({
        resource: MCP_ADDRESS,
        authorization_servers: ['http://localhost'],
      });
    }
    const signIn = await testApp.app.request('/.well-known/oauth-authorization-server');
    expect(await signIn.json()).toMatchObject({
      issuer: 'http://localhost',
      authorization_endpoint: 'http://localhost/connect',
      token_endpoint: 'http://localhost/api/oauth/token',
      registration_endpoint: 'http://localhost/api/oauth/register',
      code_challenge_methods_supported: ['S256'],
    });
  });
});

describe('connecting an app', () => {
  it('gives an app that the person allows an access token they can see and revoke', async () => {
    const request = await asked();
    const query = new URLSearchParams(request).toString();
    expect(await testApp.call.body('GET', `/oauth/request?${query}`)).toEqual({
      name: 'Claude',
      host: 'claude.ai',
    });
    const address = await answered(request);
    expect(`${address.origin}${address.pathname}`).toBe(CLAUDE);
    expect(Object.fromEntries(address.searchParams)).toMatchObject({
      state: 'keep-me',
      iss: 'http://localhost',
    });
    const { status, headers, body } = await exchange(formFor(request, address));
    expect({ status, type: body['token_type'], cached: headers.get('cache-control') }).toEqual({
      status: 200,
      type: 'Bearer',
      cached: 'no-store',
    });
    const { read, use } = await connectMcp({
      app: testApp.app,
      token: String(body['access_token']),
    });
    await read('create_account', { name: 'Cash', type: 'cash' });
    const [token] = (await testApp.call.body('GET', '/access-tokens')) as [AccessToken];
    expect(token).toMatchObject({ name: 'Claude', canChange: true });
    await testApp.call('DELETE', `/access-tokens/${token.id}`);
    await expect(use('list_accounts')).rejects.toThrow();
  });

  it('lets an app only look, at the budget of whoever allowed it', async () => {
    const { call } = await add('Sam');
    const request = await asked();
    const { body } = await exchange(
      formFor(request, await answered(request, { canChange: false, call })),
    );
    const { client, read } = await connectMcp({
      app: testApp.app,
      token: String(body['access_token']),
    });
    const { tools } = await client.listTools();
    expect(tools.map(({ name }) => name)).not.toContain('create_account');
    expect(await read('list_accounts')).toEqual([]);
    expect(await testApp.call.body('GET', '/access-tokens')).toEqual([]);
    expect(await call.body('GET', '/access-tokens')).toHaveLength(1);
  });

  it('tells an app that the person turned it down', async () => {
    const address = await answered(await asked(), { allow: false });
    expect(Object.fromEntries(address.searchParams)).toEqual({
      error: 'access_denied',
      state: 'keep-me',
      iss: 'http://localhost',
    });
  });

  it('takes any port on the person’s own device, and an app with no name or state', async () => {
    const { body } = await register({ redirect_uris: ['http://localhost/callback'] });
    expect(body).toMatchObject({ client_name: 'An AI app', token_endpoint_auth_method: 'none' });
    const request = {
      ...definedOnly({ ...(await asked()), state: undefined }),
      client_id: String(body['client_id']),
      redirect_uri: 'http://localhost:53124/callback',
    };
    const address = await answered(request);
    expect(address.port).toBe('53124');
    expect(address.searchParams.has('state')).toBe(false);
    const form = definedOnly({ ...formFor(request, address), redirect_uri: undefined });
    expect(await exchange(form)).toHaveProperty('status', 200);
  });
});

describe('keeping out apps that shouldn’t connect', () => {
  it('refuses to register anywhere but Claude or the person’s own device', async () => {
    const refusals = [
      { redirect_uris: ['https://example.com/callback'] },
      { redirect_uris: ['https://claude.ai.example.com/api/mcp/auth_callback'] },
      { redirect_uris: ['https://localhost/callback'] },
      { redirect_uris: ['nonsense'] },
      { redirect_uris: [] },
    ];
    for (const refusal of refusals) {
      expect(await register(refusal)).toMatchObject({
        status: 400,
        body: { error: 'invalid_redirect_uri' },
      });
    }
    expect(await post('/api/oauth/register', { body: '{' })).toHaveProperty('status', 400);
  });

  it('answers only to an address the app registered', async () => {
    const request = await asked();
    const wrong = [
      { ...request, redirect_uri: 'http://localhost/callback' },
      { ...request, redirect_uri: 'https://example.com' },
      { ...request, client_id: 'made-up' },
    ];
    for (const changed of wrong) {
      const answer = await testApp.call('POST', '/oauth/answer', {
        request: changed,
        allow: true,
        canChange: true,
      });
      expect(answer).toMatchObject({
        status: 400,
        body: { error: textContaining('can be trusted') },
      });
    }
  });

  it('lets only someone signed in to the app say yes, never an access token', async () => {
    const answer = { request: await asked(), allow: true, canChange: true };
    const { token } = await testApp.call.body('POST', '/access-tokens', {
      name: 'Script',
      canChange: true,
    });
    expect(await testApp.callAs(token)('POST', '/oauth/answer', answer)).toHaveProperty(
      'status',
      403,
    );
    expect(await testApp.callAs('')('POST', '/oauth/answer', answer)).toHaveProperty('status', 401);
  });

  it('takes a code once, soon, and only from the app it was given to', async () => {
    const request = await asked();
    const form = formFor(request, await answered(request));
    const other = await asked('Another');
    const refused = [
      { ...form, code_verifier: 'guessed' },
      { ...form, client_id: other.client_id },
      { ...form, redirect_uri: 'https://claude.com/api/mcp/auth_callback' },
      { ...form, code: 'made-up' },
    ];
    for (const wrong of refused) {
      expect(await exchange(wrong)).toMatchObject({
        status: 400,
        body: { error: 'invalid_grant' },
      });
    }
    testApp.setNow(new Date(NOW.getTime() + CODE_LASTS_MS + 1));
    expect(await exchange(form)).toHaveProperty('body.error', 'invalid_grant');
    testApp.setNow(NOW);
    expect(await exchange(form)).toHaveProperty('status', 200);
    expect(await exchange(form)).toHaveProperty('body.error', 'invalid_grant');
    expect(await testApp.call.body('GET', '/access-tokens')).toHaveLength(1);
  });

  it('refuses a code from someone who has since been removed', async () => {
    const { id, call } = await add('Sam');
    const request = await asked();
    const form = formFor(request, await answered(request, { call }));
    await testApp.call('DELETE', `/users/${id}`);
    expect(await exchange(form)).toHaveProperty('body.error', 'invalid_grant');
  });

  it('says what is wrong with a request for a token', async () => {
    expect(await exchange({ grant_type: 'refresh_token' })).toHaveProperty(
      'body.error',
      'unsupported_grant_type',
    );
    expect(await exchange({ grant_type: 'authorization_code' })).toHaveProperty(
      'body.error',
      'invalid_request',
    );
  });
});
