// Bundles the API into one ES module for the Vercel Function in /api, so the
// function doesn't depend on the workspace's TypeScript packages at runtime.
// Writes api/_lib/server.mjs and copies the migrations next to it.
import { build } from 'esbuild';
import { cp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../../../', import.meta.url);
const out = fileURLToPath(new URL('api/_lib/', root));

await rm(out, { recursive: true, force: true });
await build({
  entryPoints: [fileURLToPath(new URL('../src/vercel.ts', import.meta.url))],
  outfile: `${out}server.mjs`,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  // Embedded Postgres is only used locally; pg-native is an optional add-on to pg.
  external: ['@electric-sql/pglite', 'pg-native'],
  // Some bundled dependencies are CommonJS and call require().
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  // Written to server.mjs.map; api/index.js turns on Node's sourcemap support so
  // stack traces in the Vercel logs point at the TypeScript sources.
  sourcemap: true,
  logLevel: 'warning',
});
await cp(fileURLToPath(new URL('../drizzle', import.meta.url)), `${out}drizzle`, { recursive: true });
console.log('Bundled the API into api/_lib/server.mjs');
