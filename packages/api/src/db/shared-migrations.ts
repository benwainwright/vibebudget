import path from 'node:path';

export const sharedMigrations = (migrationsFolder: string) => ({
  migrationsFolder: path.join(migrationsFolder, 'shared'),
  migrationsTable: '__shared_migrations',
});
