export interface Config {
  databaseUrl: string | undefined;
  appPassword: string;
  adminName: string;
  authSecret: string;
  publicUrl: string | undefined;
  buildId: string | undefined;
  cronSecret: string | undefined;
  monzo: { clientId: string; clientSecret: string; apiUrl: string | undefined; authUrl: string | undefined } | null;
}

type Env = Record<string, string | undefined>;

const DEV_DEFAULTS = {
  APP_PASSWORD: 'budget',
  AUTH_SECRET: 'local-development-secret-change-me',
  DATABASE_URL: '.data/budget',
};

export function loadConfig(env: Env, { development = false } = {}): Config {
  const source: Env = development ? { ...DEV_DEFAULTS, ...env } : env;
  const required = (name: string): string => {
    const value = source[name];
    if (!value) throw new Error(`Missing required environment variable ${name}`);
    return value;
  };
  const monzoClientId = source.MONZO_CLIENT_ID;
  const monzoClientSecret = source.MONZO_CLIENT_SECRET;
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
  };
}
