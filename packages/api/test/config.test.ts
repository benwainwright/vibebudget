import { describe, expect, it, vi } from 'vitest';
import { createSessionToken, readSessionToken, secretsMatch } from '../src/auth.ts';
import { loadConfig } from '../src/config.ts';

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
        GOCARDLESS_SECRET_ID: 'id',
        GOCARDLESS_SECRET_KEY: 'key',
        GOCARDLESS_BASE_URL: 'http://localhost:4010',
        ENABLE_BANKING_APPLICATION_ID: 'app',
        ENABLE_BANKING_PRIVATE_KEY: '-----BEGIN KEY-----\\nabc\\n-----END KEY-----',
        ENABLE_BANKING_BASE_URL: 'http://localhost:4010/enablebanking',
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
      enableBanking: {
        applicationId: 'app',
        privateKey: '-----BEGIN KEY-----\nabc\n-----END KEY-----',
        baseUrl: 'http://localhost:4010/enablebanking',
      },
      appPassword: 'p',
      adminName: 'ben',
      authSecret: 's',
      databaseUrl: 'postgres://db',
      cronSecret: 'c',
      gocardless: { secretId: 'id', secretKey: 'key', baseUrl: 'http://localhost:4010' },
    });
  });

  it('prefers the public address it’s given to Vercel’s production domain', () => {
    const env = { APP_PASSWORD: 'p', AUTH_SECRET: 's', VERCEL_PROJECT_PRODUCTION_URL: 'budget.vercel.app' };
    expect(loadConfig({ ...env, PUBLIC_URL: 'https://budget.example' }).publicUrl).toBe('https://budget.example');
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
      enableBanking: null,
      gocardless: null,
    });
    expect(loadConfig({ MONZO_CLIENT_ID: 'id', MONZO_CLIENT_SECRET: 'secret' }, { development: true }).monzo).toEqual({
      clientId: 'id',
      clientSecret: 'secret',
      apiUrl: undefined,
      authUrl: undefined,
    });
    expect(loadConfig({ GOCARDLESS_SECRET_ID: 'a', GOCARDLESS_SECRET_KEY: 'b' }, { development: true }).gocardless).toEqual({
      secretId: 'a',
      secretKey: 'b',
      baseUrl: undefined,
    });
  });

  it('reads the Enable Banking key from a file', () => {
    const config = loadConfig(
      { ENABLE_BANKING_APPLICATION_ID: 'app', ENABLE_BANKING_PRIVATE_KEY_FILE: '/keys/app.pem' },
      { development: true, readFile: (path) => `key from ${path}` },
    );
    expect(config.enableBanking).toEqual({ applicationId: 'app', privateKey: 'key from /keys/app.pem', baseUrl: undefined });
    expect(() =>
      loadConfig(
        { ENABLE_BANKING_APPLICATION_ID: 'app', ENABLE_BANKING_PRIVATE_KEY_FILE: '/definitely/missing.pem' },
        { development: true },
      ),
    ).toThrow(/ENOENT/);
    expect(loadConfig({ ENABLE_BANKING_APPLICATION_ID: 'app' }, { development: true }).enableBanking).toBeNull();
  });
});

describe('auth', () => {
  it('compares secrets', () => {
    expect(secretsMatch('a', 'a')).toBe(true);
    expect(secretsMatch('a', 'ab')).toBe(false);
  });

  it('issues tokens that expire after 30 days', async () => {
    const session = { personId: 'someone', version: 2 };
    const token = await createSessionToken(session, 'secret', new Date());
    expect(await readSessionToken(token, 'secret')).toEqual(session);
    expect(await readSessionToken(token, 'other')).toBeNull();
    const old = await createSessionToken(session, 'secret', new Date(Date.now() - 31 * 24 * 60 * 60 * 1000));
    expect(await readSessionToken(old, 'secret')).toBeNull();
    vi.restoreAllMocks();
  });
});
