import { sql } from 'drizzle-orm';
import { boolean, integer, pgSchema, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

export const shared = pgSchema('shared');

export const users = shared.table(
  'users',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    isAdmin: boolean('is_admin').notNull().default(false),
    passwordHash: text('password_hash'),
    sessionVersion: integer('session_version').notNull().default(0),
    monzoClient: text('monzo_client'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .notNull()
      .defaultNow(),
  },
  (table) => [uniqueIndex('users_name_idx').on(sql`lower(${table.name})`)],
);
