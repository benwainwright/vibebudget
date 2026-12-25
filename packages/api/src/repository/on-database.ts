import type { Database } from '#src/db/client.ts';

export class OnDatabase {
  public constructor(protected readonly database: Database) {}
}
