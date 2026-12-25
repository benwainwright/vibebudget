import type { Database } from '../db/client.ts';

export class OnDatabase {
  public constructor(protected readonly database: Database) {}
}
