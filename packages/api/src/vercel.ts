import { SECONDS_PER_DAY } from '@budget/core';
import { fileURLToPath } from 'node:url';
import { getRequestListener } from '@hono/node-server';
import { getCache } from '@vercel/functions';
import { quietMinute } from './bank-watch/index.ts';
import { bootstrap, createWatch } from './bootstrap.ts';
import { loadConfig } from './config.ts';

// Vercel Function entry point, bundled into api/_lib/server.mjs by
// scripts/build-vercel.mjs with the migrations copied alongside (./drizzle).
// The app (and its database pool) is created once per function instance and
// reused across invocations.
// If starting up fails, such as when the database can't be reached, the error
// is logged and the next request tries again, rather than the instance crashing.
// It starts with the first request that needs it. The quick sync runs every
// minute, often in a new instance, and starting opens the database: quiet
// minutes are answered without it, so the database can sleep.
const config = loadConfig(process.env);
// Named anew when what's kept changes shape.
const WATCH_KEY = 'bank-watch-2';
const watch = createWatch(config, {
  // Vercel's Runtime Cache is shared by every instance.
  get: async () => ((await getCache().get(WATCH_KEY)) as string | null | undefined) ?? null,
  set: (value) => getCache().set(WATCH_KEY, value, { ttl: SECONDS_PER_DAY }),
});

let ready: ReturnType<typeof bootstrap> | undefined;
const start = () =>
  (ready ??= bootstrap(config, fileURLToPath(new URL('./drizzle', import.meta.url)), watch).catch((error: unknown) => {
    ready = undefined;
    console.error('The API couldn’t start:', error);
    throw error;
  }));

export default getRequestListener(
  async (request) => (await quietMinute(request, config.cronSecret, watch)) ?? (await start()).app.fetch(request),
);
