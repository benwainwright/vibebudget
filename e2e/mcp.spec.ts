import type { BudgetMonth } from '@budget/core';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, MONTH, pounds } from './support.ts';

test.describe.configure({ mode: 'serial' });

const VERIFIER = 'only-the-app-that-is-connecting-knows-this-text';
const CALLBACK = 'http://localhost:43123/callback';

interface SignInAddresses {
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint: string;
}

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const ids = await api.categories({ Everyday: ['Groceries'] });
  await api.linkMonzo();
  const app = await signedIn({ browser, api });
  await app.page.route(`${CALLBACK}?**`, (route) => route.fulfill({ body: 'Connected' }));
  return { api, app, ids };
});

async function addresses(origin: string): Promise<SignInAddresses> {
  const { api } = prepared();
  const refused = await api.request.post(`${origin}/api/mcp`);
  const [, metadata = ''] = /resource_metadata="([^"]+)"/.exec(refused.headers()['www-authenticate'] ?? '') ?? [];
  const described = await api.request.get(metadata);
  const { authorization_servers: servers } = (await described.json()) as { authorization_servers: [string] };
  const signIn = await api.request.get(`${servers[0]}/.well-known/oauth-authorization-server`);
  return (await signIn.json()) as SignInAddresses;
}

async function askToConnect(origin: string) {
  const { api, app } = prepared();
  const found = await addresses(origin);
  const registered = await api.request.post(found.registration_endpoint, { data: { client_name: 'Claude', redirect_uris: [CALLBACK] } });
  const { client_id: clientId } = (await registered.json()) as { client_id: string };
  const asked = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: CALLBACK,
    code_challenge: createHash('sha256').update(VERIFIER).digest('base64url'),
    code_challenge_method: 'S256',
  });
  await app.page.goto(`${found.authorization_endpoint}?${asked.toString()}`);
  await expect(app.connect.asking).toContainText('Claude');
  return { clientId, tokens: found.token_endpoint };
}

async function connect(origin: string, choose?: () => Promise<void>): Promise<string> {
  const { api, app } = prepared();
  const { clientId, tokens } = await askToConnect(origin);
  await choose?.();
  await app.connect.allow();
  await app.page.waitForURL(`${CALLBACK}?**`);
  const form = {
    grant_type: 'authorization_code',
    code: String(new URL(app.page.url()).searchParams.get('code')),
    client_id: clientId,
    redirect_uri: CALLBACK,
    code_verifier: VERIFIER,
  };
  const answer = await api.request.post(tokens, { form });
  return ((await answer.json()) as { access_token: string }).access_token;
}

async function clientWith(origin: string, token: string): Promise<Client> {
  const client = new Client({ name: 'e2e', version: '1' }, { versionNegotiation: { mode: 'auto' } });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${origin}/api/mcp`), { requestInit: { headers: { authorization: `Bearer ${token}` } } }),
  );
  return client;
}

test('an AI app connects by signing in, and budgets until its access is revoked', async ({ baseURL }) => {
  const { api, app, ids } = prepared();
  const origin = String(baseURL);
  const token = await connect(origin);
  const client = await clientWith(origin, token);
  const assign = (amount: number) =>
    client.callTool({ name: 'assign_to_category', arguments: { month: MONTH, id: ids['Groceries'], amount: pounds(amount) } });

  await assign(30);
  await client.callTool({ name: 'update_pot_settings', arguments: { enabled: true } });
  expect(await api.call({ method: 'GET', path: '/pots' })).toHaveProperty('settings.enabled', true);
  const { groups } = await api.call<BudgetMonth>({ method: 'GET', path: `/budget/${MONTH}` });
  expect(groups.flatMap(({ categories }) => categories)).toMatchObject([{ name: 'Groceries', assigned: pounds(30) }]);

  await app.data.gotoTokens();
  await app.data.revokeToken('Claude');
  await expect(app.data.token('Claude')).toHaveCount(0);
  await expect(assign(35)).rejects.toThrow();
  await client.close();
});

test('an AI app allowed only to look can’t change anything', async ({ baseURL }) => {
  const { app, ids } = prepared();
  const origin = String(baseURL);
  const client = await clientWith(origin, await connect(origin, () => app.connect.onlyLook()));
  const { tools } = await client.listTools();
  expect(tools.map(({ name }) => name)).not.toContain('assign_to_category');
  await expect(
    client.callTool({ name: 'assign_to_category', arguments: { month: MONTH, id: ids['Groceries'], amount: 100 } }),
  ).rejects.toThrow();
  await client.close();
});

test('an AI app is told when it asks for something that isn’t there', async ({ baseURL }) => {
  const origin = String(baseURL);
  const client = await clientWith(origin, await connect(origin));
  const answer = await client.callTool({ name: 'assign_to_category', arguments: { month: MONTH, id: 'nothing', amount: 100 } });
  expect(answer.isError).toBe(true);
  expect(JSON.stringify(answer.content)).toContain('nothing');
  await client.close();
});

test('an AI app that’s refused is sent back without access', async ({ baseURL }) => {
  const { api, app } = prepared();
  const { clientId, tokens } = await askToConnect(String(baseURL));
  await app.connect.refuse();
  await app.page.waitForURL(`${CALLBACK}?**`);
  expect(new URL(app.page.url()).searchParams.get('error')).toBe('access_denied');
  const form = { grant_type: 'authorization_code', code: 'made-up', client_id: clientId, redirect_uri: CALLBACK, code_verifier: VERIFIER };
  const answer = await api.request.post(tokens, { form });
  expect(answer.status()).toBe(400);
});
