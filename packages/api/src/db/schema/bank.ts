import {
  pgTable,
  text,
  timestamp,
  integer,
  boolean,
  type AnyPgColumn,
  primaryKey,
} from 'drizzle-orm/pg-core';

export const bankLinks = pgTable('bank_links', {
  id: text('id').primaryKey(),
  externalId: text('external_id').notNull(),
  status: text('status', { enum: ['pending', 'linked', 'failed', 'expired'] }).notNull(),
  accessExpiresAt: timestamp('access_expires_at', { withTimezone: true, mode: 'string' }),
  historyDays: integer('history_days').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
});

export const bankTokens = pgTable('bank_tokens', {
  bankLinkId: text('bank_link_id')
    .primaryKey()
    .references(() => bankLinks.id, { onDelete: 'cascade' }),
  encrypted: text('encrypted').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
});

export const accounts = pgTable('accounts', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type', { enum: ['current', 'savings', 'credit', 'cash'] }).notNull(),
  onBudget: boolean('on_budget').notNull().default(true),
  closed: boolean('closed').notNull().default(false),
  hidden: boolean('hidden').notNull().default(false),
  currency: text('currency').notNull().default('GBP'),
  bankLinkId: text('bank_link_id').references(() => bankLinks.id, { onDelete: 'set null' }),
  externalId: text('external_id').unique(),
  lastSyncedAt: timestamp('last_synced_at', { withTimezone: true, mode: 'string' }),
  bankBalance: integer('bank_balance'),
  potOf: text('pot_of').references((): AnyPgColumn => accounts.id, { onDelete: 'cascade' }),
  spentOn: text('spent_on'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
});

export const deletedImports = pgTable(
  'deleted_imports',
  {
    accountId: text('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    importId: text('import_id').notNull(),
  },
  (table) => [primaryKey({ columns: [table.accountId, table.importId] })],
);

export const potTransfers = pgTable('pot_transfers', {
  id: text('id').primaryKey(),
  potId: text('pot_id').notNull(),
  amount: integer('amount').notNull(),
  dedupeId: text('dedupe_id').notNull(),
  balanceBefore: integer('balance_before'),
  status: text('status', { enum: ['done', 'failed'] }).notNull(),
  error: text('error'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
});
