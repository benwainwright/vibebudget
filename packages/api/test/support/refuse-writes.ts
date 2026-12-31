import { sql } from 'drizzle-orm';
import type { Repository } from '#src/repository/repository.ts';
import { databaseOf } from './repository.ts';

export type Write = `${'insert' | 'update' | 'delete'} on ${string}`;

interface WhileRefusingInput<Value> {
  repository: Repository;
  write: Write;
  work: () => Promise<Value>;
}

export async function whileRefusing<Value>({ repository, write, work }: WhileRefusingInput<Value>): Promise<Value> {
  const database = databaseOf(repository);
  await database.execute(
    sql`create function refuse_write() returns trigger language plpgsql as $$ begin raise exception 'Refused by the test'; end $$`,
  );
  try {
    await database.execute(sql.raw(`create trigger refuse_write before ${write} for each row execute function refuse_write()`));
    return await work();
  } finally {
    await database.execute(sql`drop function refuse_write() cascade`);
  }
}
