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
  external: ['@electric-sql/pglite', 'pg-native'],
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
  sourcemap: true,
  logLevel: 'warning',
});
await cp(fileURLToPath(new URL('../drizzle', import.meta.url)), `${out}drizzle`, {
  recursive: true,
});
process.stdout.write('Bundled the API into api/_lib/server.mjs\n');
