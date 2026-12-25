import { sql } from 'drizzle-orm';
import { boolean, integer, pgSchema, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

/**
 * What isn't part of anyone's budget: the people who can sign in. It lives in
 * a Postgres schema of its own. Each person's budget is in another (see
 * budget-schema.ts), with every table in schema.ts, so neither can hold the
 * other's data by mistake.
 */
export const shared = pgSchema('shared');

export const users = shared.table(
  'users',
  {
    id: text('id').primaryKey(),
    /** What they sign in with. */
    name: text('name').notNull(),
    /** Can add and remove people. */
    isAdmin: boolean('is_admin').notNull().default(false),
    /** Null for the first person until they choose a password in the app: until then it's APP_PASSWORD. */
    passwordHash: text('password_hash'),
    /** Goes up when their password changes, which ends the sessions from before. */
    sessionVersion: integer('session_version').notNull().default(0),
    /** Their own Monzo client's id and secret, encrypted with a key derived from AUTH_SECRET. */
    monzoClient: text('monzo_client'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('users_name_idx').on(sql`lower(${table.name})`)],
);
