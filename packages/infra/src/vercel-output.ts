import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface VercelOutputOptions {
  /** The repository root. `.vercel/output` is written here. */
  root: string;
  /** Vercel region for the API function. lhr1 is London, next to Neon's aws-eu-west-2. */
  region?: string;
  /** When Vercel Cron runs the daily bank sync, in cron syntax (UTC). */
  syncSchedule?: string;
  /** Builders, injectable for tests. */
  buildWeb?: (webRoot: string) => Promise<void>;
  bundleApi?: (entry: string, outfile: string) => Promise<void>;
}

/** Builds the React app with Vite. */
async function viteBuild(webRoot: string): Promise<void> {
  const { build } = await import('vite');
  await build({ root: webRoot, configFile: join(webRoot, 'vite.config.ts'), logLevel: 'warn' });
}

/** Bundles the API into one ESM file for the Node.js runtime. */
async function esbuildBundle(entry: string, outfile: string): Promise<void> {
  const { build } = await import('esbuild');
  await build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    // Embedded Postgres is only used locally; pg-native is an optional add-on to pg.
    external: ['@electric-sql/pglite', 'pg-native'],
    // Some bundled dependencies are CommonJS and call require().
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
    logLevel: 'warning',
  });
}

/**
 * Produces a Vercel Build Output API (v3) directory: the static web app, one
 * Node.js function serving /api/*, and the daily sync cron job. OpenTofu uploads
 * this directory as a prebuilt deployment, so Vercel never needs to build
 * the repository itself.
 *
 * https://vercel.com/docs/build-output-api/v3
 */
export async function writeVercelOutput(options: VercelOutputOptions): Promise<string> {
  const { root, region = 'lhr1', syncSchedule = '0 6 * * *' } = options;
  const output = join(root, '.vercel', 'output');
  const functionDir = join(output, 'functions', 'api.func');
  const webRoot = join(root, 'packages', 'web');
  const apiRoot = join(root, 'packages', 'api');

  await rm(output, { recursive: true, force: true });
  await mkdir(functionDir, { recursive: true });

  await (options.buildWeb ?? viteBuild)(webRoot);
  await cp(join(webRoot, 'dist'), join(output, 'static'), { recursive: true });

  await (options.bundleApi ?? esbuildBundle)(join(apiRoot, 'src', 'vercel.ts'), join(functionDir, 'index.mjs'));
  await cp(join(apiRoot, 'drizzle'), join(functionDir, 'drizzle'), { recursive: true });

  const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
  await writeFile(
    join(functionDir, '.vc-config.json'),
    json({
      runtime: 'nodejs22.x',
      handler: 'index.mjs',
      launcherType: 'Nodejs',
      shouldAddHelpers: false,
      supportsResponseStreaming: true,
      maxDuration: 60,
      regions: [region],
    }),
  );
  await writeFile(
    join(output, 'config.json'),
    json({
      version: 3,
      routes: [
        { src: '^/assets/(.*)$', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
        { handle: 'filesystem' },
        { src: '^/api(?:/.*)?$', dest: '/api' },
        { src: '^/.*$', dest: '/index.html' },
      ],
      crons: [{ path: '/api/cron/sync', schedule: syncSchedule }],
    }),
  );
  // Marks the output as a successful build for `vercel deploy --prebuilt` and the OpenTofu Vercel provider.
  await writeFile(join(output, 'builds.json'), json({ target: 'production', argv: [], builds: [] }));
  return output;
}
