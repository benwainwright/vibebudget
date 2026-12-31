import { sql } from 'drizzle-orm';
import type { Repository } from '#src/repository/repository.ts';
import { databaseOf } from './repository.ts';

export async function readAllTables(repository: Repository): Promise<Map<string, unknown>> {
  const database = databaseOf(repository);
  const { rows: tables } = await database.execute<{ name: string }>(
    sql`select table_name as name from information_schema.tables where table_schema = 'public' and table_name <> 'data_version'`,
  );
  const contents = new Map<string, unknown>();
  for (const { name } of tables) {
    const { rows } = await database.execute(
      sql`select coalesce(jsonb_agg(to_jsonb(row_of) order by to_jsonb(row_of)::text), '[]') as saved from ${sql.identifier(name)} as row_of`,
    );
    contents.set(name, rows);
  }
  return contents;
}
