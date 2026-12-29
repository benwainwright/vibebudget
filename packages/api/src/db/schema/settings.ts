import { pgTable, text, boolean, timestamp, jsonb, integer } from 'drizzle-orm/pg-core';

export const accessTokens = pgTable('access_tokens', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  hash: text('hash').notNull().unique(),
  canChange: boolean('can_change').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true, mode: 'string' }),
});

export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
});

export const receivedChanges = pgTable('received_changes', {
  key: text('key').primaryKey(),
  receivedAt: timestamp('received_at', { withTimezone: true, mode: 'string' }).notNull(),
  status: integer('status'),
  answer: text('answer'),
});

export const dataVersion = pgTable('data_version', {
  id: integer('id').primaryKey(),
  version: integer('version').notNull(),
  revisions: jsonb('revisions').$type<Record<string, number>>().notNull().default({}),
});
