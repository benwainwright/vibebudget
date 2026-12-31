import { findValueIfKnown, hasText } from '@budget/core';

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

const readText = (value: string | undefined): string | undefined => (hasText(value) ? value : undefined);

function readPublicUrl(source: Environment): string | undefined {
  const deployedTo = source['VERCEL_PROJECT_PRODUCTION_URL'];
  return readText(source['PUBLIC_URL']) ?? (hasText(deployedTo) ? `https://${deployedTo}` : undefined);
}

function readMonzo(source: Environment): Config['monzo'] {
  const clientId = source['MONZO_CLIENT_ID'];
  const clientSecret = source['MONZO_CLIENT_SECRET'];
  return hasText(clientId) && hasText(clientSecret)
    ? {
        clientId,
        clientSecret,
        apiUrl: readText(source['MONZO_API_URL']),
        authUrl: readText(source['MONZO_AUTH_URL']),
      }
    : null;
}

export function loadConfig(environment: Environment, { development = false } = {}): Config {
  const source: Environment = development ? { ...DEV_DEFAULTS, ...environment } : environment;
  const requireSetting = (name: string): string => {
    const value = findValueIfKnown(source, name);
    if (!hasText(value)) {
      throw new Error(`Missing required environment variable ${name}`);
    }
    return value;
  };
  return {
    databaseUrl: source['DATABASE_URL'],
    appPassword: requireSetting('APP_PASSWORD'),
    adminName: readText(source['ADMIN_NAME']) ?? 'admin',
    authSecret: requireSetting('AUTH_SECRET'),
    publicUrl: readPublicUrl(source),
    buildId: readText(source['VERCEL_DEPLOYMENT_ID']),
    cronSecret: readText(source['CRON_SECRET']),
    monzo: readMonzo(source),
  };
}
