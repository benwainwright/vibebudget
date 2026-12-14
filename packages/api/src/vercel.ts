import { fileURLToPath } from 'node:url';
import { getRequestListener } from '@hono/node-server';
import { bootstrap } from './bootstrap.ts';
import { loadConfig } from './config.ts';

// Vercel Function entry point. The app (and its database pool) is created once
// per function instance and reused across invocations.
const ready = bootstrap(loadConfig(process.env), fileURLToPath(new URL('../drizzle', import.meta.url)));

export default getRequestListener(async (request) => (await ready).app.fetch(request));
