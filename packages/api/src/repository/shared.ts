import {
  TRANSFER_CATEGORY_ID,
  TRANSFER_PAYEE,
  withShownPayee,
  type BankProviderId,
  type SortOrder,
  type Transaction,
  type TransactionSort,
} from '@budget/core';
import { desc, eq, getTableColumns, sql, type SQL } from 'drizzle-orm';
import * as schema from '../db/schema.ts';
import { BadRequestError } from '../errors.ts';

export type BankLink = typeof schema.bankLinks.$inferSelect;
export type NewBankLink = typeof schema.bankLinks.$inferInsert;
export type AccountRow = typeof schema.accounts.$inferSelect;
export type TransactionRow = typeof schema.transactions.$inferSelect;

export interface ImportedTransaction {
  importId: string;
  date: string;
  amount: number;
  payee: string;
  memo: string;
  categoryId?: string | null;
  recurringId?: string | null;
  /** Makes it a transfer to or from this account once imported. */
  transferAccountId?: string | null;
  /** True when you chose its category yourself, such as while it was pending. */
  categoryByHand?: boolean;
  /** Money moved between the account and one of its savings pots (`potId`), not spent. */
  potTransfer?: boolean;
  /** The bank's savings pot it was paid from or into. */
  potId?: string | null;
  /** On a move to or from a pot, the account the bank keeps that pot's own payments in. */
  potAccountId?: string;
}

export interface TransactionFilter {
  accountId?: string;
  uncategorised?: boolean;
  /** Only transactions with this tag. */
  tag?: string;
  /** Only transactions paid from or into this savings pot. */
  potId?: string;
  /** Only these transactions, such as the ones a search matched. */
  ids?: readonly string[];
}

/** A tag in use, and how many transactions have it. */
export interface TagCount {
  tag: string;
  count: number;
}

export interface TransactionPage {
  items: Transaction[];
  /** Pass back as `cursor` for the next page; null on the last page. */
  nextCursor: string | null;
}

/** The import id of the transaction that holds a linked account's opening balance. */
export const STARTING_BALANCE_ID = 'starting-balance';

export interface PotTransferRecord {
  id: string;
  potId: string;
  /** Positive moved money into the pot, negative took it out. */
  amount: number;
  dedupeId: string;
  /** The pot's balance just before; null for moves made before it was kept. */
  balanceBefore: number | null;
  status: 'done' | 'failed';
  error: string | null;
  createdAt: string;
}

/** What automation decided for one transaction. */
/** Picks out a pending payment. */
export interface PendingKey {
  accountId: string;
  importId: string;
}

export interface TransactionLinks {
  id: string;
  categoryId: string | null;
  recurringId: string | null;
  /** Makes it a transfer to or from this account. */
  transferAccountId?: string | null;
  /** Renames the payee. */
  payee?: string;
  /** Sets the memo. */
  memo?: string;
}

/** A table's columns, but for the conditions kept only until they're converted to a query. */
export function withoutConditions<T extends { conditions: unknown }>(columns: T): Omit<T, 'conditions'> {
  const { conditions: _, ...rest } = columns;
  return rest;
}
export const RULE_COLUMNS = withoutConditions(getTableColumns(schema.rules));
export const RECURRING_COLUMNS = withoutConditions(getTableColumns(schema.recurringTransactions));

/** How many days apart the two sides of a transfer can be, as banks date them. */
export const TRANSFER_MATCH_DAYS = 5;

export const daysApart = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

export interface LinkedAccount {
  id: string;
  externalId: string;
  bankLinkId: string;
  lastSyncedAt: string | null;
  provider: BankProviderId;
}

export interface PotAccountRow {
  id: string;
  potId: string;
  name: string;
  closed: boolean;
  /** When the app first had the pot. What was in it then already allows for payments made before. */
  createdAt: string;
}

export interface NewLinkedAccount {
  name: string;
  currency: string;
  bankLinkId: string;
  externalId: string;
}

export const id = () => crypto.randomUUID();

/** Postgres returns timestamps like "2026-12-14 18:31:59.9+00"; convert them to ISO 8601. */
export function toIso(value: string | null): string | null {
  return value === null ? null : new Date(value.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')).toISOString();
}

/**
 * The payee a transaction shows. The name a transfer came with stays in the
 * table, for rules to go by and to go back to if it stops being a transfer.
 * Written in full, not as parameters, so it can be grouped by.
 */
export const SHOWN_PAYEE = sql<string>`case when ${schema.transactions.categoryId} = ${sql.raw(`'${TRANSFER_CATEGORY_ID}'`)} then ${sql.raw(`'${TRANSFER_PAYEE}'`)} else ${schema.transactions.payee} end`;

export function toTransaction(row: TransactionRow): Transaction {
  return withShownPayee({
    id: row.id,
    accountId: row.accountId,
    date: row.date,
    amount: row.amount,
    payee: row.payee,
    memo: row.memo,
    memoByHand: row.memoByHand,
    note: row.note,
    tags: row.tags,
    categoryId: row.categoryId,
    categoryByHand: row.categoryByHand,
    source: row.source,
    recurringId: row.recurringId,
    splits: [],
    transferAccountId: row.transferAccountId,
    awaitingBank: row.awaitingBank,
    ...(row.pendingImportId === null ? {} : { pendingImportId: row.pendingImportId }),
  });
}

/** One key for a pending payment, from its account and the bank's id. */
export const pendingKey = ({ accountId, importId }: PendingKey) => `${accountId} ${importId}`;

/**
 * On the books: everything but transactions typed in by hand that wait for the
 * bank's, which count towards nothing until they're paired or kept.
 */
export const ON_BOOKS = eq(schema.transactions.awaitingBank, false);

export const NEWEST_FIRST = [desc(schema.transactions.date), desc(schema.transactions.createdAt), desc(schema.transactions.id)];

/**
 * A page link. Newest first, it is the last row's position, so pages stay
 * stable while new transactions arrive. In any other order it is how many
 * rows came before.
 */
export type Cursor = [string, string, string] | [number];

export const encodeCursor = (parts: Cursor) => Buffer.from(JSON.stringify(parts)).toString('base64url');

export function decodeCursor(cursor: string, keyed: boolean): Cursor {
  try {
    const parts = JSON.parse(Buffer.from(cursor, 'base64url').toString()) as unknown;
    if (keyed && Array.isArray(parts) && parts.length === 3 && parts.every((part) => typeof part === 'string')) {
      return parts as [string, string, string];
    }
    if (!keyed && Array.isArray(parts) && parts.length === 1 && Number.isSafeInteger(parts[0]) && (parts[0] as number) > 0) {
      return parts as [number];
    }
  } catch {
    // Fall through to the error below.
  }
  throw new BadRequestError('That page link is no longer valid');
}

/** Sorting by anything else keeps the newest first among equals, then a fixed order. */
export const SORT_COLUMNS: Record<Exclude<TransactionSort, 'date'>, SQL | typeof schema.transactions.amount> = {
  amount: schema.transactions.amount,
  payee: sql`lower(${SHOWN_PAYEE})`,
  category: sql`lower(${schema.categories.name})`,
  account: sql`lower(${schema.accounts.name})`,
};

export interface TransactionOrder {
  sort?: TransactionSort;
  order?: SortOrder;
}

export const TABLE_NAMES = new Map<unknown, string>([
  [schema.rules, 'Rule'],
  [schema.recurringTransactions, 'Scheduled transaction'],
  [schema.categoryGroups, 'Category group'],
  [schema.categories, 'Category'],
]);

export const IMPORT_BATCH = 200;
