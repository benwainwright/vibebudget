import { required, conditionsToQuery, parseQuery } from '@budget/core';
import { eq, isNotNull } from 'drizzle-orm';
import type { Database } from './client.ts';
import * as schema from './schema.ts';

const bracketed = (query: string) => {
  const parsed = parseQuery(query);
  return parsed.ok && parsed.query?.type === 'or' ? `(${query})` : query;
};

export async function convertConditions(database: Database): Promise<number> {
  let converted = 0;
  for (const table of [schema.rules, schema.recurringTransactions]) {
    const rows = await database
      .select({ id: table.id, conditions: table.conditions, query: table.query })
      .from(table)
      .where(isNotNull(table.conditions));
    if (rows.length === 0) {
      continue;
    }
    const accountRows = await database
      .select({ id: schema.accounts.id, name: schema.accounts.name })
      .from(schema.accounts);
    const accounts = new Map(accountRows.map((row) => [row.id, row.name]));
    for (const row of rows) {
      const fromConditions = conditionsToQuery(
        required(row.conditions),
        (id) => accounts.get(id) ?? id,
      );
      const query =
        row.query === '' ? fromConditions : `${bracketed(fromConditions)} and ${row.query}`;
      await database.update(table).set({ query, conditions: null }).where(eq(table.id, row.id));
      converted++;
    }
  }
  return converted;
}
