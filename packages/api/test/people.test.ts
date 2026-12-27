import { sql } from 'drizzle-orm';
import { sign } from 'hono/jwt';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { webhookSecret } from '#src/auth.ts';
import { log } from '#src/log.ts';
import { anyText } from './support/matchers.ts';
import { add, type Call, PASSWORD, testApp } from './support/people-fixtures.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

const names = async (call: Call) => {
  const accounts = await call.body('GET', '/accounts');
  return accounts.map((account) => account.name);
};

describe('the first person', () => {
  it('is the admin, and signs in with the app’s password, by name or without one', async () => {
    for (const name of [undefined, 'admin', 'ADMIN']) {
      const call = await testApp.signIn('secret', name);
      expect(await call.body('GET', '/me')).toEqual({
        id: 'owner',
        name: 'admin',
        isAdmin: true,
        createdAt: anyText,
        ownMonzoClient: null,
      });
    }
  });

  it('stays signed in from before there were other people', async () => {
    const before = await sign(
      { sub: 'owner', iat: 1, exp: Math.floor(Date.now() / 1000) + 1000 },
      'auth-secret',
      'HS256',
    );
    expect(await testApp.callAs(before).body('GET', '/me')).toHaveProperty('isAdmin', true);
  });

  it('keeps using access tokens and the webhook address from before', async () => {
    const { token } = (await testApp.call.body('POST', '/access-tokens', { name: 'Old' })) as {
      token: string;
    };
    const { createHash, createHmac } = await import('node:crypto');
    const old = token.replace('.owner', '');
    const hash = createHash('sha256').update(old).digest('hex');
    await testApp.database.db.execute(sql`update access_tokens set hash = ${hash}`);
    expect(await testApp.callAs(old).status('GET', '/accounts')).toBe(200);
    const secretBefore = createHmac('sha256', 'auth-secret')
      .update('monzo-webhook')
      .digest('hex')
      .slice(0, 32);
    expect(webhookSecret('auth-secret', 'owner')).toBe(secretBefore);
  });

  it('can choose another name and password, which ends every other session', async () => {
    const elsewhere = await testApp.signIn('secret');
    expect(await testApp.call.body('PATCH', '/me', { name: 'Ben' })).toHaveProperty('name', 'Ben');
    expect(
      await testApp.call.error('POST', '/me/password', { current: 'wrong', password: PASSWORD }),
    ).toBe('Your current password isn’t right');
    expect(
      await testApp.call.status('POST', '/me/password', { current: 'secret', password: 'short' }),
    ).toBe(400);
    const { token } = await testApp.call.body('POST', '/me/password', {
      current: 'secret',
      password: PASSWORD,
    });
    expect(await testApp.callAs(token).body('GET', '/me')).toHaveProperty('name', 'Ben');
    expect(await elsewhere('GET', '/me')).toHaveProperty('status', 401);
    expect(await testApp.send.status('POST', '/auth/login', { password: 'secret' })).toBe(401);
    expect(
      await testApp.send.status('POST', '/auth/login', { name: 'ben', password: PASSWORD }),
    ).toBe(200);
    await testApp.people.ensureOwner('admin');
    expect(await testApp.people.find('owner')).toHaveProperty('name', 'Ben');
  });
});

describe('adding people', () => {
  it('lets them sign in, to a budget of their own', async () => {
    const sam = await add('Sam');
    expect(await sam.call.body('GET', '/me')).toMatchObject({
      name: 'Sam',
      isAdmin: false,
      ownMonzoClient: false,
    });
    const users = await testApp.call.body('GET', '/users');
    expect(users.map((user) => user.name)).toEqual(['admin', 'Sam']);

    await testApp.call('POST', '/accounts', {
      name: 'Ben’s cash',
      type: 'cash',
      startingBalance: 5000,
    });
    const group = await testApp.call.body('POST', '/groups', { name: 'Ben’s bills' });
    const category = await testApp.call.body('POST', '/categories', {
      groupId: group.id,
      name: 'Rent',
    });
    await sam.call('POST', '/accounts', { name: 'Sam’s cash', type: 'cash', startingBalance: 700 });
    expect(await names(testApp.call)).toEqual(['Ben’s cash']);
    expect(await names(sam.call)).toEqual(['Sam’s cash']);
    expect(await sam.call.body('GET', '/categories')).toEqual({ groups: [], categories: [] });
    expect(await sam.call.status('PATCH', `/categories/${category.id}`, { name: 'Mine' })).toBe(
      404,
    );
    expect(await sam.call.body('GET', '/budget/2026-12')).toHaveProperty('readyToAssign', 700);
    expect(await testApp.call.body('GET', '/budget/2026-12')).toHaveProperty('readyToAssign', 5000);
  });

  it('keeps a change made in several steps to whoever made it', async () => {
    const sam = await add('Sam');
    await testApp.call('POST', '/accounts', {
      name: 'Ben’s cash',
      type: 'cash',
      startingBalance: 5000,
    });
    const { body: file } = await testApp.call('GET', '/export');
    expect(await sam.call.status('POST', '/import', file)).toBe(200);
    const [mine] = await sam.call.body('GET', '/accounts');
    expect(mine!.name).toBe('Ben’s cash');
    await sam.call('POST', '/import', { ...file, tables: {} });
    expect(await sam.call.body('GET', '/accounts')).toEqual([]);
    expect(await testApp.call.body('GET', '/accounts')).toHaveLength(1);
    const broken = {
      ...file,
      tables: {
        ...file.tables,
        assignments: [{ month: '2026-12', categoryId: 'none', amount: 1 }],
      },
    };
    expect(await sam.call.status('POST', '/import', broken)).toBe(400);
    expect(await sam.call.body('GET', '/accounts')).toEqual([]);
  });

  it('never answers one person with what the browser kept for another', async () => {
    const sam = await add('Sam');
    const get = (call: Call, etag = '') =>
      testApp.app.request('/api/accounts', {
        headers: { authorization: `Bearer ${call.token}`, 'if-none-match': etag },
      });
    const { headers } = await get(sam.call);
    const etag = headers.get('etag') as string;
    expect(await get(sam.call, etag)).toHaveProperty('status', 304);
    const version = await testApp.repository.copies.dataVersion();
    const ours = await get(
      testApp.call,
      etag.replace(/\.\d+\./, () => `.${String(version)}.`),
    );
    expect(ours.status).toBe(200);
    expect(ours.headers.get('vary')).toBe('authorization');
  });

  it('is only for the admin, in the app', async () => {
    const sam = await add('Sam');
    for (const [method, path, body] of [
      ['GET', '/users'],
      ['POST', '/users', { name: 'Eve', password: PASSWORD }],
      ['POST', '/users/owner/password', { password: PASSWORD }],
      ['DELETE', '/users/owner'],
    ] as const) {
      expect(await sam.call(method, path, body)).toEqual({
        status: 403,
        body: { error: 'Only the admin can do this' },
      });
    }
    const { token } = await testApp.call.body('POST', '/access-tokens', {
      name: 'Script',
      canChange: true,
    });
    for (const path of ['/users', '/me']) {
      expect(await testApp.callAs(token).status('GET', path)).toBe(403);
    }
    expect(await testApp.app.request('/api/users')).toHaveProperty('status', 401);
  });

  it('refuses a name that’s taken, and a short password', async () => {
    const sam = await add('Sam');
    expect(await testApp.call.error('POST', '/users', { name: 'sam', password: PASSWORD })).toBe(
      'Someone is already called sam',
    );
    expect(await testApp.call.status('POST', '/users', { name: 'Eve', password: 'short' })).toBe(
      400,
    );
    expect(await sam.call.status('PATCH', '/me', { name: 'Admin' })).toBe(400);
    expect(await sam.call.body('PATCH', '/me', { name: 'SAM' })).toHaveProperty('name', 'SAM');
  });

  it('gives a new password to someone who forgot theirs, signing them out', async () => {
    const sam = await add('Sam');
    expect(
      await testApp.call.status('POST', `/users/${sam.id}/password`, {
        password: 'another password',
      }),
    ).toBe(200);
    expect(await sam.call.status('GET', '/me')).toBe(401);
    expect(
      await testApp.send.status('POST', '/auth/login', { name: 'Sam', password: PASSWORD }),
    ).toBe(401);
    const signInResult = await testApp.signIn('another password', 'Sam');
    expect(await signInResult.status('GET', '/me')).toBe(200);
    expect(
      await testApp.call.status('POST', '/users/nobody/password', { password: PASSWORD }),
    ).toBe(404);
    expect(await testApp.call.status('POST', '/users/owner/password', { password: PASSWORD })).toBe(
      400,
    );
  });

  it('removes someone and their budget for good, but not the admin', async () => {
    const sam = await add('Sam');
    const { token } = await sam.call.body('POST', '/access-tokens', { name: 'Script' });
    expect(await testApp.callAs(token).status('GET', '/accounts')).toBe(200);
    const schemas = async () => {
      const { rows } = (await testApp.database.db.execute(
        sql`select nspname from pg_namespace`,
      )) as { rows: { nspname: string }[] };
      return rows.map((row) => row.nspname);
    };
    const theirs = `budget_${sam.id.replaceAll('-', '')}`;
    expect(await schemas()).toContain(theirs);
    expect(await testApp.call.status('DELETE', `/users/${sam.id}`)).toBe(200);
    expect(await schemas()).not.toContain(theirs);
    expect(await sam.call.status('GET', '/accounts')).toBe(401);
    expect(await testApp.callAs(token).status('GET', '/accounts')).toBe(401);
    expect(
      await testApp.send.status('POST', '/auth/login', { name: 'Sam', password: PASSWORD }),
    ).toBe(401);
    expect(await testApp.call.status('DELETE', `/users/${sam.id}`)).toBe(404);
    expect(await testApp.call.error('DELETE', '/users/owner')).toBe('The admin can’t be removed');
  });

  it('tries again to open a budget that couldn’t be', async () => {
    const sam = await add('Sam');
    const error = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    vi.spyOn(testApp.database, 'openBudget').mockRejectedValueOnce(new Error('asleep'));
    expect(await sam.call.status('GET', '/accounts')).toBe(500);
    expect(await sam.call.status('GET', '/accounts')).toBe(200);
    expect(error).toHaveBeenCalled();
  });
});
