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
  /** Our reference, sent to the provider and returned on the redirect. */
  id: text('id').primaryKey(),
  provider: text('provider', { enum: ['monzo', 'enablebanking', 'gocardless'] })
    .notNull()
    .default('gocardless'),
  /**
   * The provider's id for this consent: a GoCardless requisition, an Enable
   * Banking session or a Monzo user id. While a Monzo link is pending it holds
   * the redirect URL, which Monzo needs again to issue the token.
   */
  requisitionId: text('requisition_id').notNull(),
  institutionId: text('institution_id').notNull(),
  institutionName: text('institution_name').notNull(),
  /** "expired" means the provider stopped sharing data (e.g. Monzo's 90-day re-approval). */
  status: text('status', { enum: ['pending', 'linked', 'failed', 'expired'] }).notNull(),
  accessExpiresAt: timestamp('access_expires_at', { withTimezone: true, mode: 'string' }),
  historyDays: integer('history_days').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
});

/**
 * OAuth tokens for providers that issue them per link (Monzo), encrypted with
 * a key derived from AUTH_SECRET.
 */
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
  /** Left out of the sidebar; still synced and budgeted. */
  hidden: boolean('hidden').notNull().default(false),
  currency: text('currency').notNull().default('GBP'),
  bankLinkId: text('bank_link_id').references(() => bankLinks.id, { onDelete: 'set null' }),
  /** The provider's account id. */
  externalId: text('external_id').unique(),
  lastSyncedAt: timestamp('last_synced_at', { withTimezone: true, mode: 'string' }),
  /** The balance the bank reported at the last sync, to check the app's against. Null if the bank doesn't say. */
  bankBalance: integer('bank_balance'),
  /** For a savings pot (Monzo's), the account it belongs to; its external id is then the pot's id. */
  potOf: text('pot_of').references((): AnyPgColumn => accounts.id, { onDelete: 'cascade' }),
  /** For a pot you can't spend from: the category money put in it counts as spent on. The pot is then off the budget. */
  spentOn: text('spent_on'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
});

export const categoryGroups = pgTable('category_groups', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  /** The Monzo pot that holds this group's money, unless a category names its own. */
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
  /** The Monzo pot that holds this category's money. */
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

/**
 * Targets: each holds from its month until a later one for the same category. Null ends a target.
 * The defaults are what targets were before they had kinds: monthly, by the last day, refilling.
 */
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

/** The months a category's target is snoozed in: it asks for nothing then, and carries on after. */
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

/** Categorisation rules, tried in sort order; the first whose query matches wins. */
export const rules = pgTable('rules', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  enabled: boolean('enabled').notNull().default(true),
  /** What a transaction must match, in the query language. */
  query: text('query').notNull().default(''),
  /** How rules matched before the query language; converted to `query`, then cleared. */
  conditions: jsonb('conditions').$type<Condition[]>(),
  /** A category id or a reserved id ("income", "transfer"); null when the rule sets none. */
  categoryId: text('category_id'),
  /** With the transfer category: the account the money goes to or comes from. */
  transferAccountId: text('transfer_account_id').references(() => accounts.id, { onDelete: 'set null' }),
  /** What the rule renames the payee to, if it does. */
  payee: text('payee'),
  /** The memo the rule sets, blank to clear it, if it sets one. */
  memo: text('memo'),
});

/** Bills, subscriptions and wages you expect to repeat, and how to recognise them. */
export const recurringTransactions = pgTable('recurring_transactions', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  frequency: text('frequency').$type<Frequency>().notNull(),
  categoryId: text('category_id'),
  /** The expected amount, signed like a transaction. */
  amount: integer('amount'),
  /** The date of the one-off payment, or of one payment in the series that the others follow from. */
  anchorDate: text('anchor_date'),
  /** When the payment after the anchor is due, if not one period on. The series follows on from it. */
  nextDate: text('next_date'),
  /** Marks your pay, which divides the year into budgeting periods. */
  isSalary: boolean('is_salary').notNull().default(false),
  /** What a transaction must match, in the query language. */
  query: text('query').notNull().default(''),
  /** How schedules matched before the query language; converted to `query`, then cleared. */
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
    /** True when you typed the memo yourself, so rules leave it alone. */
    memoByHand: boolean('memo_by_hand').notNull().default(false),
    /** Your own note about the transaction. */
    note: text('note').notNull().default(''),
    /** Lower-case labels for finding transactions again. */
    tags: text('tags')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** A category id, or one of the reserved ids ("income", "transfer"), or null. */
    categoryId: text('category_id'),
    /** True when you chose the category yourself, so rules and schedules leave it alone. */
    categoryByHand: boolean('category_by_hand').notNull().default(false),
    source: text('source', { enum: ['manual', 'bank'] }).notNull(),
    /** The bank's id for the transaction, used to avoid importing it twice. */
    importId: text('import_id'),
    /** The recurring transaction this was recognised as. */
    recurringId: text('recurring_id').references(() => recurringTransactions.id, { onDelete: 'set null' }),
    /** For a transfer, the other account. */
    transferAccountId: text('transfer_account_id').references(() => accounts.id, { onDelete: 'set null' }),
    /** For a transfer, the transaction that is its other side, in the other account. */
    transferId: text('transfer_id').references((): AnyPgColumn => transactions.id, { onDelete: 'set null' }),
    /** Made up by this app as the other side of a transfer, rather than from the bank or typed in. */
    madeForTransfer: boolean('made_for_transfer').notNull().default(false),
    /** The bank's savings pot the money came out of or went into, such as a bill paid from a Monzo pot. */
    potId: text('pot_id'),
    /** Typed in by hand and waiting for the bank's transaction to pair with, so it isn't counted twice. */
    awaitingBank: boolean('awaiting_bank').notNull().default(false),
    /** While waiting, the bank's pending payment it was paired with: it becomes that payment's transaction when it settles. */
    pendingImportId: text('pending_import_id'),
    /** The bank's transaction once paired with one typed in, so it isn't offered for pairing again. */
    paired: boolean('paired').notNull().default(false),
    /** A pending payment you settled yourself: when the bank settles it, its date and amount become the bank's. */
    settledByHand: boolean('settled_by_hand').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('transactions_import_idx').on(table.accountId, table.importId),
    index('transactions_date_idx').on(table.date),
    // For each transaction's running balance: everything before it in its account.
    index('transactions_account_order_idx').on(table.accountId, table.date, table.createdAt, table.id),
    index('transactions_recurring_idx').on(table.recurringId),
    index('transactions_tags_idx').using('gin', table.tags),
    index('transactions_pot_idx').on(table.potId),
  ],
);

/**
 * Scheduled payments you settled yourself, by the date each was due: matched to
 * a transaction the schedule's query missed or, with no transaction, dismissed.
 */
export const settledPayments = pgTable(
  'settled_payments',
  {
    recurringId: text('recurring_id')
      .notNull()
      .references(() => recurringTransactions.id, { onDelete: 'cascade' }),
    /** The date it was due. */
    date: text('date').notNull(),
    /** The transaction that paid it; deleting that makes the payment unpaid again. Null when dismissed. */
    transactionId: text('transaction_id')
      .unique()
      .references(() => transactions.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.recurringId, table.date] })],
);

/** One payment of a schedule that you expect on another date, for another amount, or split. The rest stay as scheduled. */
export const paymentChanges = pgTable(
  'payment_changes',
  {
    recurringId: text('recurring_id')
      .notNull()
      .references(() => recurringTransactions.id, { onDelete: 'cascade' }),
    /** The date the schedule gives it. */
    due: text('due').notNull(),
    /** When it's now expected. */
    date: text('date').notNull(),
    /** Null for any amount. */
    amount: integer('amount'),
    splits: jsonb('splits').$type<PaymentPart[]>().notNull().default([]),
  },
  (table) => [primaryKey({ columns: [table.recurringId, table.due] })],
);

/** A transaction spread across several categories. The parts add up to the transaction's amount. */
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
    /** For a part that is a transfer: the other account. */
    transferAccountId: text('transfer_account_id').references(() => accounts.id, { onDelete: 'set null' }),
    /** For a part that is a transfer: the transaction that is its other side, in the other account. */
    transferId: text('transfer_id').references(() => transactions.id, { onDelete: 'set null' }),
  },
  (table) => [index('transaction_splits_transaction_idx').on(table.transactionId)],
);

/** Bank transactions you deleted, so syncing doesn't bring them back. */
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

/**
 * Card payments the bank hasn't settled yet. They're shown, but kept apart
 * from transactions so they count towards nothing until they settle. Each
 * sync replaces an account's list.
 */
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
    /** Chosen while it was pending, and given to the transaction when it settles. */
    categoryId: text('category_id'),
    transferAccountId: text('transfer_account_id').references(() => accounts.id, { onDelete: 'set null' }),
    /** True once you choose the category; until then rules and payee memory choose it at each sync. */
    chosen: boolean('chosen').notNull().default(false),
    /** The scheduled transaction it was recognised as. */
    recurringId: text('recurring_id').references(() => recurringTransactions.id, { onDelete: 'set null' }),
  },
  (table) => [primaryKey({ columns: [table.accountId, table.importId] })],
);

/** Tags you give a payee, so queries can match all of a kind, such as `payee.tag = bar`. */
export const payeeTags = pgTable('payee_tags', {
  /** The payee's name, as transactions have it. */
  payee: text('payee').primaryKey(),
  /** Lower-case, like a transaction's tags. */
  tags: text('tags')
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
});

/** Tokens for reaching the API from other programs. Only a hash of each is kept. */
export const accessTokens = pgTable('access_tokens', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  /** SHA-256 of the token, in hex. */
  hash: text('hash').notNull().unique(),
  /** False when it can only read. */
  canChange: boolean('can_change').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true, mode: 'string' }),
});

/** App-wide settings, one row per key. */
export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
});

/**
 * A count that goes up with every change to the budget's data, from the app,
 * a sync or a bank webhook alike: database triggers on each table keep it
 * (see the data_version migration). Its one row lets a request check whether
 * anything has changed without reading the data itself.
 */
export const dataVersion = pgTable('data_version', {
  id: integer('id').primaryKey(),
  version: integer('version').notNull(),
});

/** Every transfer the app made between the account and a pot, for the record. */
export const potTransfers = pgTable('pot_transfers', {
  id: text('id').primaryKey(),
  potId: text('pot_id').notNull(),
  /** Positive moves money into the pot, negative takes it out. */
  amount: integer('amount').notNull(),
  dedupeId: text('dedupe_id').notNull(),
  /** The pot's balance just before, to tell when the bank has carried a move out. */
  balanceBefore: integer('balance_before'),
  status: text('status', { enum: ['done', 'failed'] }).notNull(),
  error: text('error'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
});

/**
 * Every change you made to what's assigned on the budget: an amount typed in,
 * money moved, or a month reset. What auto budget assigned is in its runs. Each
 * change names its category as it was then, as it may be renamed or deleted.
 */
export const budgetMoves = pgTable('budget_moves', {
  id: text('id').primaryKey(),
  month: text('month').notNull(),
  how: text('how', { enum: BUDGET_MOVE_KINDS }).notNull(),
  /** What each category gained, or lost (negative). Any difference came from, or went to, Ready to Assign. */
  changes: jsonb('changes').$type<BudgetChange[]>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
});

/**
 * Each time auto budget ran, and what it did, so the app can say so. While it
 * runs, `finishedAt` is null; `outcome` is what it assigned and why, and
 * `error` what went wrong if it didn't finish.
 */
export const autoBudgetRuns = pgTable('auto_budget_runs', {
  id: text('id').primaryKey(),
  /** What started it: you, or income arriving. */
  trigger: jsonb('trigger').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true, mode: 'string' }).notNull(),
  finishedAt: timestamp('finished_at', { withTimezone: true, mode: 'string' }),
  outcome: jsonb('outcome'),
  error: text('error'),
});

/** "What ifs" to forecast with: each lays changes over the budget, which stays as it is. */
export const scenarios = pgTable('scenarios', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  /** The changes, which name categories and schedules by id. Ones since deleted are left out when it's used. */
  overlay: jsonb('overlay').$type<ScenarioOverlay>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
});
