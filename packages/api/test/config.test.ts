import { describe, expect, it, vi } from 'vitest';
import { createSessionToken, isValidSessionToken, secretsMatch } from '../src/auth.ts';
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
      }),
    ).toEqual({
      appPassword: 'p',
      authSecret: 's',
      databaseUrl: 'postgres://db',
      cronSecret: 'c',
      gocardless: { secretId: 'id', secretKey: 'key', baseUrl: 'http://localhost:4010' },
    });
  });

  it('uses local defaults in development', () => {
    expect(loadConfig({ CRON_SECRET: '' }, { development: true })).toEqual({
      appPassword: 'budget',
      authSecret: 'local-development-secret-change-me',
      databaseUrl: '.data/budget',
      cronSecret: undefined,
      gocardless: null,
    });
    expect(loadConfig({ GOCARDLESS_SECRET_ID: 'a', GOCARDLESS_SECRET_KEY: 'b' }, { development: true }).gocardless).toEqual({
      secretId: 'a',
      secretKey: 'b',
      baseUrl: undefined,
    });
  });
});

describe('auth', () => {
  it('compares secrets', () => {
    expect(secretsMatch('a', 'a')).toBe(true);
    expect(secretsMatch('a', 'ab')).toBe(false);
  });

  it('issues tokens that expire after 30 days', async () => {
    const token = await createSessionToken('secret', new Date());
    expect(await isValidSessionToken(token, 'secret')).toBe(true);
    expect(await isValidSessionToken(token, 'other')).toBe(false);
    const old = await createSessionToken('secret', new Date(Date.now() - 31 * 24 * 60 * 60 * 1000));
    expect(await isValidSessionToken(old, 'secret')).toBe(false);
    vi.restoreAllMocks();
  });
});
