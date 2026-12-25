import { PGlite } from '@electric-sql/pglite';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { TestProject } from 'vitest/node';
import { setUpPGlite } from '#src/db/open-pglite.ts';
import { migrationsFolder } from './migrations-folder.ts';

declare module 'vitest' {
  interface ProvidedContext {
    databaseSnapshot: string;
  }
}

export default async function prepareDatabase(project: TestProject): Promise<() => Promise<void>> {
  const client = new PGlite();
  await setUpPGlite(client, migrationsFolder);
  const dump = await client.dumpDataDir('none');
  await client.close();
  const folder = await mkdtemp(path.join(tmpdir(), 'budget-api-'));
  const snapshot = path.join(folder, 'database.tar');
  await writeFile(snapshot, new Uint8Array(await dump.arrayBuffer()));
  project.provide('databaseSnapshot', snapshot);
  return () => rm(folder, { recursive: true });
}
