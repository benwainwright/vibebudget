import { valueIfKnown } from '@budget/core';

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

type Environment = Record<string, string | undefined>;

const DEV_DEFAULTS = {
  APP_PASSWORD: 'budget',
  AUTH_SECRET: 'local-development-secret-change-me',
  DATABASE_URL: '.data/budget',
};

function publicUrlIn(source: Environment): string | undefined {
  const deployedTo = source['VERCEL_PROJECT_PRODUCTION_URL'];
  return source['PUBLIC_URL'] || (deployedTo ? `https://${deployedTo}` : undefined);
}

function monzoIn(source: Environment): Config['monzo'] {
  const clientId = source['MONZO_CLIENT_ID'];
  const clientSecret = source['MONZO_CLIENT_SECRET'];
  return clientId && clientSecret
    ? { clientId, clientSecret, apiUrl: source['MONZO_API_URL'] || undefined, authUrl: source['MONZO_AUTH_URL'] || undefined }
    : null;
}

export function loadConfig(environment: Environment, { development = false } = {}): Config {
  const source: Environment = development ? { ...DEV_DEFAULTS, ...environment } : environment;
  const required = (name: string): string => {
    const value = valueIfKnown(source, name);
    if (!value) {
      throw new Error(`Missing required environment variable ${name}`);
    }
    return value;
  };
  return {
    databaseUrl: source['DATABASE_URL'],
    appPassword: required('APP_PASSWORD'),
    adminName: source['ADMIN_NAME'] || 'admin',
    authSecret: required('AUTH_SECRET'),
    publicUrl: publicUrlIn(source),
    buildId: source['VERCEL_DEPLOYMENT_ID'] || undefined,
    cronSecret: source['CRON_SECRET'] || undefined,
    monzo: monzoIn(source),
  };
}
