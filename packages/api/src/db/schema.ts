import {
  BUDGET_MOVE_KINDS,
  TARGET_KINDS,
  TARGET_MODES,
  TARGET_UNITS,
  type BudgetChange,
  type Condition,
  type Frequency,
  type PaymentPart,
  type ScenarioOverlay,
} from '@budget/core';
import { sql } from 'drizzle-orm';
import { type AnyPgColumn, boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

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

export const categoryGroups = pgTable('category_groups', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  potId: text('pot_id'),
});

export const categories = pgTable('categories', {
  id: text('id').primaryKey(),
  groupId: text('group_id')
    .notNull()
    .references(() => categoryGroups.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  hidden: boolean('hidden').notNull().default(false),
  potId: text('pot_id'),
});

export const assignments = pgTable(
  'assignments',
  {
    month: text('month').notNull(),
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    amount: integer('amount').notNull(),
  },
  (table) => [primaryKey({ columns: [table.month, table.categoryId] })],
);

export const categoryTargets = pgTable(
  'category_targets',
  {
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    month: text('month').notNull(),
    amount: integer('amount'),
    kind: text('kind', { enum: TARGET_KINDS }).notNull().default('monthly'),
    mode: text('mode', { enum: TARGET_MODES }).notNull().default('refill'),
    dueDate: text('due_date'),
    repeat: boolean('repeat').notNull().default(true),
    every: integer('every').notNull().default(1),
    unit: text('unit', { enum: TARGET_UNITS }).notNull().default('month'),
  },
  (table) => [primaryKey({ columns: [table.categoryId, table.month] })],
);

export const targetSnoozes = pgTable(
  'target_snoozes',
  {
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    month: text('month').notNull(),
  },
  (table) => [primaryKey({ columns: [table.categoryId, table.month] })],
);

export const rules = pgTable('rules', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  enabled: boolean('enabled').notNull().default(true),
  query: text('query').notNull().default(''),
  conditions: jsonb('conditions').$type<Condition[]>(),
  categoryId: text('category_id'),
  transferAccountId: text('transfer_account_id').references(() => accounts.id, { onDelete: 'set null' }),
  payee: text('payee'),
  memo: text('memo'),
});

export const recurringTransactions = pgTable('recurring_transactions', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  frequency: text('frequency').$type<Frequency>().notNull(),
  categoryId: text('category_id'),
  amount: integer('amount'),
  anchorDate: text('anchor_date'),
  nextDate: text('next_date'),
  isSalary: boolean('is_salary').notNull().default(false),
  query: text('query').notNull().default(''),
  conditions: jsonb('conditions').$type<Condition[]>(),
  sortOrder: integer('sort_order').notNull().default(0),
});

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
    recurringId: text('recurring_id').references(() => recurringTransactions.id, { onDelete: 'set null' }),
    transferAccountId: text('transfer_account_id').references(() => accounts.id, { onDelete: 'set null' }),
    transferId: text('transfer_id').references((): AnyPgColumn => transactions.id, { onDelete: 'set null' }),
    madeForTransfer: boolean('made_for_transfer').notNull().default(false),
    potId: text('pot_id'),
    awaitingBank: boolean('awaiting_bank').notNull().default(false),
    pendingImportId: text('pending_import_id'),
    paired: boolean('paired').notNull().default(false),
    settledByHand: boolean('settled_by_hand').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('transactions_import_idx').on(table.accountId, table.importId),
    index('transactions_date_idx').on(table.date),
    index('transactions_account_order_idx').on(table.accountId, table.date, table.createdAt, table.id),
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

export const paymentChanges = pgTable(
  'payment_changes',
  {
    recurringId: text('recurring_id')
      .notNull()
      .references(() => recurringTransactions.id, { onDelete: 'cascade' }),
    due: text('due').notNull(),
    date: text('date').notNull(),
    amount: integer('amount'),
    splits: jsonb('splits').$type<PaymentPart[]>().notNull().default([]),
  },
  (table) => [primaryKey({ columns: [table.recurringId, table.due] })],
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
    transferAccountId: text('transfer_account_id').references(() => accounts.id, { onDelete: 'set null' }),
    transferId: text('transfer_id').references(() => transactions.id, { onDelete: 'set null' }),
  },
  (table) => [index('transaction_splits_transaction_idx').on(table.transactionId)],
);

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
    memo: text('memo').notNull().default(''),
    categoryId: text('category_id'),
    transferAccountId: text('transfer_account_id').references(() => accounts.id, { onDelete: 'set null' }),
    chosen: boolean('chosen').notNull().default(false),
    recurringId: text('recurring_id').references(() => recurringTransactions.id, { onDelete: 'set null' }),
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

export const dataVersion = pgTable('data_version', {
  id: integer('id').primaryKey(),
  version: integer('version').notNull(),
});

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

export const budgetMoves = pgTable('budget_moves', {
  id: text('id').primaryKey(),
  month: text('month').notNull(),
  how: text('how', { enum: BUDGET_MOVE_KINDS }).notNull(),
  changes: jsonb('changes').$type<BudgetChange[]>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
});

export const autoBudgetRuns = pgTable('auto_budget_runs', {
  id: text('id').primaryKey(),
  trigger: jsonb('trigger').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true, mode: 'string' }).notNull(),
  finishedAt: timestamp('finished_at', { withTimezone: true, mode: 'string' }),
  outcome: jsonb('outcome'),
  error: text('error'),
});

export const scenarios = pgTable('scenarios', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  overlay: jsonb('overlay').$type<ScenarioOverlay>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
});
