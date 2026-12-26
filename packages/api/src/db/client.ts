import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type * as schema from './schema.ts';

interface QueryRows<Row> {
  rows: Row[];
}

interface QueryRowsHKT extends PgQueryResultHKT {
  type: QueryRows<this['row']>;
}

export type Database = PgDatabase<QueryRowsHKT, typeof schema>;

export interface DatabaseHandle {
  db: Database;
  openBudget(name: string): Promise<Database>;
  close(): Promise<void>;
}
