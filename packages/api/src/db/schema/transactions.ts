import {
  pgTable,
  text,
  integer,
  boolean,
  type AnyPgColumn,
  timestamp,
  uniqueIndex,
  index,
  primaryKey,
} from 'drizzle-orm/pg-core';
import { accounts } from './bank.ts';
import { sql } from 'drizzle-orm';
import { recurringTransactions } from './schedules.ts';

export const transactions = pgTable(
  'transactions',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    amount: integer('amount').notNull(),
    payee: text('payee').notNull().default(''),
    bankPayee: text('bank_payee'),
    memo: text('memo').notNull().default(''),
    memoByHand: boolean('memo_by_hand').notNull().default(false),
    note: text('note').notNull().default(''),
    tags: text('tags')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    categoryId: text('category_id'),
    categoryByHand: boolean('category_by_hand').notNull().default(false),
    source: text('source', { enum: ['manual', 'bank'] }).notNull(),
    importId: text('import_id'),
    recurringId: text('recurring_id').references(() => recurringTransactions.id, {
      onDelete: 'set null',
    }),
    transferAccountId: text('transfer_account_id').references(() => accounts.id, {
      onDelete: 'set null',
    }),
    transferId: text('transfer_id').references((): AnyPgColumn => transactions.id, {
      onDelete: 'set null',
    }),
    madeForTransfer: boolean('made_for_transfer').notNull().default(false),
    potId: text('pot_id'),
    awaitingBank: boolean('awaiting_bank').notNull().default(false),
    pendingImportId: text('pending_import_id'),
    paired: boolean('paired').notNull().default(false),
    settledByHand: boolean('settled_by_hand').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('transactions_import_idx').on(table.accountId, table.importId),
    index('transactions_date_idx').on(table.date),
    index('transactions_account_order_idx').on(
      table.accountId,
      table.date,
      table.createdAt,
      table.id,
    ),
    index('transactions_recurring_idx').on(table.recurringId),
    index('transactions_tags_idx').using('gin', table.tags),
    index('transactions_pot_idx').on(table.potId),
  ],
);

export const settledPayments = pgTable(
  'settled_payments',
  {
    recurringId: text('recurring_id')
      .notNull()
      .references(() => recurringTransactions.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    transactionId: text('transaction_id')
      .unique()
      .references(() => transactions.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.recurringId, table.date] })],
);

export const transactionSplits = pgTable(
  'transaction_splits',
  {
    id: text('id').primaryKey(),
    transactionId: text('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    categoryId: text('category_id').notNull(),
    amount: integer('amount').notNull(),
    payee: text('payee').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    transferAccountId: text('transfer_account_id').references(() => accounts.id, {
      onDelete: 'set null',
    }),
    transferId: text('transfer_id').references(() => transactions.id, { onDelete: 'set null' }),
  },
  (table) => [index('transaction_splits_transaction_idx').on(table.transactionId)],
);

export const pendingTransactions = pgTable(
  'pending_transactions',
  {
    accountId: text('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    importId: text('import_id').notNull(),
    date: text('date').notNull(),
    amount: integer('amount').notNull(),
    payee: text('payee').notNull().default(''),
    bankPayee: text('bank_payee'),
    memo: text('memo').notNull().default(''),
    categoryId: text('category_id'),
    transferAccountId: text('transfer_account_id').references(() => accounts.id, {
      onDelete: 'set null',
    }),
    chosen: boolean('chosen').notNull().default(false),
    recurringId: text('recurring_id').references(() => recurringTransactions.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [primaryKey({ columns: [table.accountId, table.importId] })],
);

export const payeeTags = pgTable('payee_tags', {
  payee: text('payee').primaryKey(),
  tags: text('tags')
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
});
