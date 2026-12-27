import { log } from './log.ts';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { bootstrap } from './bootstrap.ts';
import { loadConfig } from './config.ts';

const DEFAULT_PORT = 3001;

const config = loadConfig(process.env, { development: process.env['NODE_ENV'] !== 'production' });
const { app } = await bootstrap({
  config,
  migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)),
});
const port = Number(process.env['PORT'] ?? DEFAULT_PORT);
serve({ fetch: app.fetch, port }, () => {
  log.info(`Budget API listening on http://localhost:${String(port)}`);
  if (!config.monzo) {
    log.info('Monzo isn’t configured, so linking it is off. See .env.example.');
  }
});
