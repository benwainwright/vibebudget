import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { bootstrap } from './bootstrap.ts';
import { loadConfig } from './config.ts';

// Local development server. Uses embedded Postgres on disk unless DATABASE_URL
// points at a real Postgres server.
const config = loadConfig(process.env, { development: process.env.NODE_ENV !== 'production' });
if (config.databaseUrl && !config.databaseUrl.includes('://')) {
  mkdirSync(config.databaseUrl, { recursive: true });
}
const { app } = await bootstrap(config, fileURLToPath(new URL('../drizzle', import.meta.url)));
const port = Number(process.env.PORT ?? 3001);
serve({ fetch: app.fetch, port }, () => {
  console.log(`Budget API listening on http://localhost:${port}`);
  if (!config.monzo && !config.gocardless && !config.enableBanking) {
    console.log('No bank provider is configured, so bank linking is off. See .env.example.');
  }
});
