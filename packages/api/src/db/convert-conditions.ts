import { conditionsToQuery, parseQuery, type Condition } from '@budget/core';
import { eq, isNotNull } from 'drizzle-orm';
import type { Database } from './client.ts';
import * as schema from './schema.ts';

/** A query that can have more clauses added with `and`: one with `or` at the top goes in brackets. */
const bracketed = (query: string) => {
  const parsed = parseQuery(query);
  return parsed.ok && parsed.query?.type === 'or' ? `(${query})` : query;
};

/**
 * Rewrites the conditions of rules and schedules made before the query
 * language as queries, once: each is cleared once converted, so this finds
 * nothing to do after the first time. Accounts are named as they are now.
 */
export async function convertConditions(db: Database): Promise<number> {
  let converted = 0;
  for (const table of [schema.rules, schema.recurringTransactions]) {
    const rows = await db
      .select({ id: table.id, conditions: table.conditions, query: table.query })
      .from(table)
      .where(isNotNull(table.conditions));
    if (rows.length === 0) continue;
    const accounts = new Map(
      (await db.select({ id: schema.accounts.id, name: schema.accounts.name }).from(schema.accounts)).map((row) => [row.id, row.name]),
    );
    for (const row of rows) {
      const fromConditions = conditionsToQuery(row.conditions as Condition[], (id) => accounts.get(id) ?? id);
      // A schedule's dates may already be in its query.
      const query = row.query === '' ? fromConditions : `${bracketed(fromConditions)} and ${row.query}`;
      await db.update(table).set({ query, conditions: null }).where(eq(table.id, row.id));
      converted++;
    }
  }
  return converted;
}
