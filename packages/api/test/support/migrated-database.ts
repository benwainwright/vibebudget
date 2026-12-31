import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import type { DatabaseHandle } from '#src/db/client.ts';
import { setUpPGlite } from '#src/db/open-pglite.ts';
import { migrationsFolder } from './migrations-folder.ts';

const SAVED_MIGRATIONS = path.resolve('node_modules/.cache/migrated-database');
const SETUP = fileURLToPath(new URL('../../src/db/', import.meta.url));
const PGLITE_PACKAGE = fileURLToPath(import.meta.resolve('@electric-sql/pglite/package.json'));

const filesIn = (folder: string): string[] =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .map((name) => path.join(folder, name))
    .filter((file) => path.extname(file) !== '')
    .toSorted((left, right) => left.localeCompare(right));

const fingerprintOfSetup = (): string => {
  const hash = createHash('sha256');
  for (const file of [...filesIn(migrationsFolder), ...filesIn(SETUP), PGLITE_PACKAGE]) {
    hash.update(file).update(readFileSync(file));
  }
  return hash.digest('hex');
};

const removeOutdatedSaves = (current: string): void => {
  for (const name of readdirSync(SAVED_MIGRATIONS)) {
    if (name.endsWith('.tar') && path.join(SAVED_MIGRATIONS, name) !== current) {
      rmSync(path.join(SAVED_MIGRATIONS, name), { force: true });
    }
  }
};

async function saveMigratedDatabase(file: string): Promise<void> {
  const client = new PGlite();
  await setUpPGlite(client, migrationsFolder);
  const contents = await client.dumpDataDir('none');
  await client.close();
  mkdirSync(SAVED_MIGRATIONS, { recursive: true });
  const unfinished = `${file}.${String(process.pid)}`;
  await Bun.write(unfinished, contents);
  renameSync(unfinished, file);
  removeOutdatedSaves(file);
}

export async function openMigratedDatabase(): Promise<DatabaseHandle> {
  const file = path.join(SAVED_MIGRATIONS, `${fingerprintOfSetup()}.tar`);
  if (!existsSync(file)) {
    await saveMigratedDatabase(file);
  }
  return setUpPGlite(new PGlite({ loadDataDir: Bun.file(file) }), migrationsFolder);
}
