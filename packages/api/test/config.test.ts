import { describe, expect, it, vi } from 'vitest';
import { areSecretsEqual, createSessionToken, readSessionToken } from '#src/auth.ts';
import { loadConfig } from '#src/config.ts';

describe('loadConfig', () => {
  it('requires secrets in deployed environments', () => {
    expect(() => loadConfig({})).toThrow(/APP_PASSWORD/);
    expect(() => loadConfig({ APP_PASSWORD: 'p' })).toThrow(/AUTH_SECRET/);
  });

  it('reads everything from the environment', () => {
    expect(
      loadConfig({
        APP_PASSWORD: 'p',
        AUTH_SECRET: 's',
        DATABASE_URL: 'postgres://db',
        CRON_SECRET: 'c',
        MONZO_CLIENT_ID: 'oauth2client_1',
        ADMIN_NAME: 'ben',
        MONZO_CLIENT_SECRET: 'mnzconf.secret',
        MONZO_API_URL: 'http://localhost:4010/monzo',
        MONZO_AUTH_URL: 'http://localhost:4010/monzo/auth',
        VERCEL_PROJECT_PRODUCTION_URL: 'budget.vercel.app',
        VERCEL_DEPLOYMENT_ID: 'dpl_1',
      }),
    ).toEqual({
      publicUrl: 'https://budget.vercel.app',
      buildId: 'dpl_1',
      monzo: {
        clientId: 'oauth2client_1',
        clientSecret: 'mnzconf.secret',
        apiUrl: 'http://localhost:4010/monzo',
        authUrl: 'http://localhost:4010/monzo/auth',
      },
      appPassword: 'p',
      adminName: 'ben',
      authSecret: 's',
      databaseUrl: 'postgres://db',
      cronSecret: 'c',
    });
  });

  it('prefers the public address it’s given to Vercel’s production domain', () => {
    const environment = {
      APP_PASSWORD: 'p',
      AUTH_SECRET: 's',
      VERCEL_PROJECT_PRODUCTION_URL: 'budget.vercel.app',
    };
    expect(loadConfig({ ...environment, PUBLIC_URL: 'https://budget.example' }).publicUrl).toBe(
      'https://budget.example',
    );
  });

  it('uses local defaults in development', () => {
    expect(loadConfig({ CRON_SECRET: '' }, { development: true })).toEqual({
      appPassword: 'budget',
      adminName: 'admin',
      authSecret: 'local-development-secret-change-me',
      databaseUrl: '.data/budget',
      publicUrl: undefined,
      buildId: undefined,
      cronSecret: undefined,
      monzo: null,
    });
    expect(
      loadConfig({ MONZO_CLIENT_ID: 'id', MONZO_CLIENT_SECRET: 'secret' }, { development: true })
        .monzo,
    ).toEqual({
      clientId: 'id',
      clientSecret: 'secret',
      apiUrl: undefined,
      authUrl: undefined,
    });
    expect(loadConfig({ MONZO_CLIENT_ID: 'id' }, { development: true }).monzo).toBeNull();
  });
});

describe('auth', () => {
  it('compares secrets', () => {
    expect(areSecretsEqual('a', 'a')).toBe(true);
    expect(areSecretsEqual('a', 'ab')).toBe(false);
  });

  it('issues tokens that expire after 30 days', async () => {
    const session = { personId: 'someone', version: 2 };
    const token = await createSessionToken({ session, secret: 'secret', now: new Date() });
    expect(await readSessionToken(token, 'secret')).toEqual(session);
    expect(await readSessionToken(token, 'other')).toBeNull();
    const old = await createSessionToken({
      session,
      secret: 'secret',
      now: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000),
    });
    expect(await readSessionToken(old, 'secret')).toBeNull();
    vi.restoreAllMocks();
  });
});
