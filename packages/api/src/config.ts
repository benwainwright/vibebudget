import { readFileSync } from 'node:fs';

export interface Config {
  /** postgres:// URL, a directory for embedded Postgres, or memory://. */
  databaseUrl: string | undefined;
  /** The first person's password, until they choose another in the app. */
  appPassword: string;
  /** The name the first person signs in with to begin with. They can change it in the app. */
  adminName: string;
  /** Secret used to sign session tokens. */
  authSecret: string;
  /**
   * The app's lasting public address, for Monzo's webhooks: PUBLIC_URL, or else
   * the production domain Vercel gives. A deployment's own address changes
   * with each deploy, and Vercel's protection keeps Monzo out of it.
   */
  publicUrl: string | undefined;
  /** Which deployment this is, from Vercel, so responses kept by a browser from another one aren't taken as current. */
  buildId: string | undefined;
  /** Vercel sends this as a bearer token when it runs the daily sync cron job. */
  cronSecret: string | undefined;
  monzo: { clientId: string; clientSecret: string; apiUrl: string | undefined; authUrl: string | undefined } | null;
  enableBanking: { applicationId: string; privateKey: string; baseUrl: string | undefined } | null;
  gocardless: { secretId: string; secretKey: string; baseUrl: string | undefined } | null;
}

type Env = Record<string, string | undefined>;

/**
 * The Enable Banking private key, from ENABLE_BANKING_PRIVATE_KEY (the PEM
 * text; "\n" escapes are allowed, as some hosts store values on one line) or
 * ENABLE_BANKING_PRIVATE_KEY_FILE (a path to the .pem file).
 */
function enableBankingKey(source: Env, readFile: (path: string) => string): string | undefined {
  if (source.ENABLE_BANKING_PRIVATE_KEY) return source.ENABLE_BANKING_PRIVATE_KEY.replace(/\\n/g, '\n');
  if (source.ENABLE_BANKING_PRIVATE_KEY_FILE) return readFile(source.ENABLE_BANKING_PRIVATE_KEY_FILE);
  return undefined;
}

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
export function loadConfig(env: Env, { development = false, readFile = (path: string) => readFileSync(path, 'utf8') } = {}): Config {
  const source: Env = development ? { ...DEV_DEFAULTS, ...env } : env;
  const required = (name: string): string => {
    const value = source[name];
    if (!value) throw new Error(`Missing required environment variable ${name}`);
    return value;
  };
  const applicationId = source.ENABLE_BANKING_APPLICATION_ID;
  const privateKey = enableBankingKey(source, readFile);
  const monzoClientId = source.MONZO_CLIENT_ID;
  const monzoClientSecret = source.MONZO_CLIENT_SECRET;
  const secretId = source.GOCARDLESS_SECRET_ID;
  const secretKey = source.GOCARDLESS_SECRET_KEY;
  return {
    databaseUrl: source.DATABASE_URL,
    appPassword: required('APP_PASSWORD'),
    adminName: source.ADMIN_NAME || 'admin',
    authSecret: required('AUTH_SECRET'),
    publicUrl: source.PUBLIC_URL || (source.VERCEL_PROJECT_PRODUCTION_URL ? `https://${source.VERCEL_PROJECT_PRODUCTION_URL}` : undefined),
    buildId: source.VERCEL_DEPLOYMENT_ID || undefined,
    cronSecret: source.CRON_SECRET || undefined,
    monzo:
      monzoClientId && monzoClientSecret
        ? {
            clientId: monzoClientId,
            clientSecret: monzoClientSecret,
            apiUrl: source.MONZO_API_URL || undefined,
            authUrl: source.MONZO_AUTH_URL || undefined,
          }
        : null,
    enableBanking: applicationId && privateKey ? { applicationId, privateKey, baseUrl: source.ENABLE_BANKING_BASE_URL || undefined } : null,
    gocardless: secretId && secretKey ? { secretId, secretKey, baseUrl: source.GOCARDLESS_BASE_URL || undefined } : null,
  };
}
