import { SECONDS_PER_DAY } from '@budget/core';
import { fileURLToPath } from 'node:url';
import { getRequestListener } from '@hono/node-server';
import { getCache } from '@vercel/functions';
import { quietMinute } from './bank-watch/quiet-minute.ts';
import { bootstrap, createWatch } from './bootstrap.ts';
import { loadConfig } from './config.ts';
import { startOnce } from './start-once.ts';

const config = loadConfig(process.env);
const WATCH_KEY = 'bank-watch-2';
const watch = createWatch(config, {
  get: async () => {
    const kept = await getCache().get(WATCH_KEY);
    return typeof kept === 'string' ? kept : null;
  },
  set: (value) => getCache().set(WATCH_KEY, value, { ttl: SECONDS_PER_DAY }),
});

const start = startOnce(() =>
  bootstrap({
    config,
    migrationsFolder: fileURLToPath(new URL('drizzle', import.meta.url)),
    watch,
  }),
);

export default getRequestListener(async (request) => {
  const quiet = await quietMinute({ request, cronSecret: config.cronSecret, watch });
  if (quiet) {
    return quiet;
  }
  const { app } = await start();
  return app.fetch(request);
});
