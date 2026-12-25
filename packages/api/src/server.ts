import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { bootstrap } from './bootstrap.ts';
import { loadConfig } from './config.ts';

const DEFAULT_PORT = 3001;

// Local development server. Uses embedded Postgres on disk unless DATABASE_URL
// points at a real Postgres server.
const config = loadConfig(process.env, { development: process.env.NODE_ENV !== 'production' });
if (config.databaseUrl && !config.databaseUrl.includes('://')) {
  mkdirSync(config.databaseUrl, { recursive: true });
}
const { app } = await bootstrap(config, fileURLToPath(new URL('../drizzle', import.meta.url)));
const port = Number(process.env.PORT ?? DEFAULT_PORT);
serve({ fetch: app.fetch, port }, () => {
  console.log(`Budget API listening on http://localhost:${String(port)}`);
  if (!config.monzo) {
    console.log('Monzo isn’t configured, so linking it is off. See .env.example.');
  }
});
