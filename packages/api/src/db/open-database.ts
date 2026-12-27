import { hasText } from '@budget/core';
import type { DatabaseHandle } from './client.ts';

const isPostgres = (url: string): boolean => /^postgres(ql)?:\/\//.test(url);

export async function openDatabase(
  url: string | undefined,
  migrationsFolder: string,
): Promise<DatabaseHandle> {
  if (hasText(url) && isPostgres(url)) {
    const { openPostgres } = await import('./open-postgres.ts');
    return openPostgres(url, migrationsFolder);
  }
  const { openPGlite } = await import('./open-pglite.ts');
  return openPGlite(url !== 'memory://' && hasText(url) ? url : undefined, migrationsFolder);
}
