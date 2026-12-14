import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { writeVercelOutput } from '../src/vercel-output.ts';

// Fixtures live inside the repository so bundlers can resolve its node_modules.
const here = fileURLToPath(new URL('.', import.meta.url));
let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(here, '.fixture-'));
  await mkdir(join(root, 'packages', 'web'), { recursive: true });
  await mkdir(join(root, 'packages', 'api', 'src'), { recursive: true });
  await mkdir(join(root, 'packages', 'api', 'drizzle'), { recursive: true });
  await writeFile(join(root, 'packages', 'web', 'index.html'), '<!doctype html><div id="root"></div><script type="module" src="/main.ts"></script>');
  await writeFile(join(root, 'packages', 'web', 'main.ts'), 'document.title = "fixture";');
  await writeFile(join(root, 'packages', 'web', 'vite.config.ts'), 'export default {};');
  await writeFile(
    join(root, 'packages', 'api', 'src', 'vercel.ts'),
    "import { getRequestListener } from '@hono/node-server';\nexport default getRequestListener(() => new Response('ok'));",
  );
  await writeFile(join(root, 'packages', 'api', 'drizzle', '0000_init.sql'), 'select 1;');
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const read = async (...path: string[]) => readFile(join(root, '.vercel', 'output', ...path), 'utf8');

describe('writeVercelOutput', () => {
  it('builds the web app and bundles the API into a Vercel Build Output directory', async () => {
    const output = await writeVercelOutput({ root });
    expect(output).toBe(join(root, '.vercel', 'output'));

    expect(await read('static', 'index.html')).toContain('<div id="root">');
    expect(await read('functions', 'api.func', 'index.mjs')).toContain('createRequire');
    expect(await read('functions', 'api.func', 'drizzle', '0000_init.sql')).toBe('select 1;');
    expect(JSON.parse(await read('functions', 'api.func', '.vc-config.json'))).toMatchObject({
      runtime: 'nodejs22.x',
      handler: 'index.mjs',
      launcherType: 'Nodejs',
      regions: ['lhr1'],
    });
    const config = JSON.parse(await read('config.json'));
    expect(config.routes).toContainEqual({ src: '^/api(?:/.*)?$', dest: '/api' });
    expect(config.routes.at(-1)).toEqual({ src: '^/.*$', dest: '/index.html' });
    expect(config.crons).toEqual([{ path: '/api/cron/sync', schedule: '0 6 * * *' }]);
    expect(JSON.parse(await read('builds.json')).target).toBe('production');
  });

  it('accepts a region, a schedule and custom builders', async () => {
    const calls: string[] = [];
    await writeVercelOutput({
      root,
      region: 'fra1',
      syncSchedule: '0 */12 * * *',
      buildWeb: async (webRoot) => {
        calls.push('web');
        await mkdir(join(webRoot, 'dist'), { recursive: true });
        await writeFile(join(webRoot, 'dist', 'index.html'), 'stub');
      },
      bundleApi: async (_entry, outfile) => {
        calls.push('api');
        await writeFile(outfile, 'stub');
      },
    });
    expect(calls).toEqual(['web', 'api']);
    expect(JSON.parse(await read('functions', 'api.func', '.vc-config.json')).regions).toEqual(['fra1']);
    expect(JSON.parse(await read('config.json')).crons[0].schedule).toBe('0 */12 * * *');
  });
});
