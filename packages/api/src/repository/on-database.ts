import type { Database } from '../db/client.ts';

export class OnDatabase {
  constructor(protected readonly database: Database) {}
}
