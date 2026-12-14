export interface Config {
  /** postgres:// URL, a directory for embedded Postgres, or memory://. */
  databaseUrl: string | undefined;
  /** The password you sign in to the app with. */
  appPassword: string;
  /** Secret used to sign session tokens. */
  authSecret: string;
  /** Vercel sends this as a bearer token when it runs the daily sync cron job. */
  cronSecret: string | undefined;
  gocardless: { secretId: string; secretKey: string; baseUrl: string | undefined } | null;
}

type Env = Record<string, string | undefined>;

const DEV_DEFAULTS = {
  APP_PASSWORD: 'budget',
  AUTH_SECRET: 'local-development-secret-change-me',
  DATABASE_URL: '.data/budget',
};

/**
 * Reads configuration from environment variables. With `development` set,
 * missing values fall back to safe local defaults so `npm run dev` works with
 * no setup; deployed environments must set them explicitly.
 */
export function loadConfig(env: Env, { development = false } = {}): Config {
  const source: Env = development ? { ...DEV_DEFAULTS, ...env } : env;
  const required = (name: string): string => {
    const value = source[name];
    if (!value) throw new Error(`Missing required environment variable ${name}`);
    return value;
  };
  const secretId = source.GOCARDLESS_SECRET_ID;
  const secretKey = source.GOCARDLESS_SECRET_KEY;
  return {
    databaseUrl: source.DATABASE_URL,
    appPassword: required('APP_PASSWORD'),
    authSecret: required('AUTH_SECRET'),
    cronSecret: source.CRON_SECRET || undefined,
    gocardless: secretId && secretKey ? { secretId, secretKey, baseUrl: source.GOCARDLESS_BASE_URL || undefined } : null,
  };
}
