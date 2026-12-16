import { fileURLToPath } from 'node:url';
import { getRequestListener } from '@hono/node-server';
import { bootstrap } from './bootstrap.ts';
import { loadConfig } from './config.ts';

// Vercel Function entry point, bundled into api/_lib/server.mjs by
// scripts/build-vercel.mjs with the migrations copied alongside (./drizzle).
// The app (and its database pool) is created once per function instance and
// reused across invocations.
// If starting up fails, such as when the database can't be reached, the error
// is logged and the next request tries again, rather than the instance crashing.
let ready: ReturnType<typeof bootstrap> | undefined;
const start = () =>
  (ready ??= bootstrap(loadConfig(process.env), fileURLToPath(new URL('./drizzle', import.meta.url))).catch((error: unknown) => {
    ready = undefined;
    console.error('The API couldn’t start:', error);
    throw error;
  }));
void start().catch(() => undefined);

export default getRequestListener(async (request) => (await start()).app.fetch(request));
