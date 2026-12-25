import { SECONDS_PER_DAY } from '@budget/core';
import { fileURLToPath } from 'node:url';
import { getRequestListener } from '@hono/node-server';
import { getCache } from '@vercel/functions';
import { quietMinute } from './bank-watch/index.ts';
import { bootstrap, createWatch } from './bootstrap.ts';
import { loadConfig } from './config.ts';

const config = loadConfig(process.env);
const WATCH_KEY = 'bank-watch-2';
const watch = createWatch(config, {
  get: async () => ((await getCache().get(WATCH_KEY)) as string | null | undefined) ?? null,
  set: (value) => getCache().set(WATCH_KEY, value, { ttl: SECONDS_PER_DAY }),
});

let ready: ReturnType<typeof bootstrap> | undefined;
const start = () =>
  (ready ??= bootstrap(config, fileURLToPath(new URL('drizzle', import.meta.url)), watch).catch((error: unknown) => {
    ready = undefined;
    console.error('The API couldn’t start:', error);
    throw error;
  }));

export default getRequestListener(
  async (request) => (await quietMinute({ request, cronSecret: config.cronSecret, watch })) ?? (await start()).app.fetch(request),
);
