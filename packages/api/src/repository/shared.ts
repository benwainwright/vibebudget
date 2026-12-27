import type { PaymentPart, Split } from '@budget/core';
import {
  MS_PER_DAY,
  TRANSFER_CATEGORY_ID,
  TRANSFER_PAYEE,
  withShownPayee,
  type SortOrder,
  type Transaction,
  type TransactionSort,
} from '@budget/core';
import { desc, eq, getTableColumns, sql, type SQL } from 'drizzle-orm';
import * as schema from '#src/db/schema.ts';
import { BadRequestError } from '#src/errors.ts';

export type BankLink = typeof schema.bankLinks.$inferSelect;
export type NewBankLink = typeof schema.bankLinks.$inferInsert;
export type AccountRow = typeof schema.accounts.$inferSelect;
export type TransactionRow = typeof schema.transactions.$inferSelect;

export interface ImportedTransaction {
  importId: string;
  date: string;
  amount: number;
  payee: string;
  bankPayee?: string | null | undefined;
  memo: string;
  categoryId?: string | null;
  recurringId?: string | null;
  transferAccountId?: string | null;
  categoryByHand?: boolean;
  potTransfer?: boolean;
  potId?: string | null | undefined;
  potAccountId?: string;
}

export interface TransactionFilter {
  accountId?: string | undefined;
  uncategorised?: boolean;
  tag?: string | undefined;
  potId?: string | undefined;
  ids?: readonly string[] | undefined;
}

export interface TagCount {
  tag: string;
  count: number;
}

export interface TransactionPage {
  items: Transaction[];
  nextCursor: string | null;
}

export const STARTING_BALANCE_ID = 'starting-balance';

export interface PotTransferRecord {
  id: string;
  potId: string;
  amount: number;
  dedupeId: string;
  balanceBefore: number | null;
  status: 'done' | 'failed';
  error: string | null;
  createdAt: string;
}

export interface PendingKey {
  accountId: string;
  importId: string;
}

export type PendingLinks = PendingKey & Omit<TransactionLinks, 'id'>;

export interface TransactionLinks {
  id: string;
  categoryId: string | null;
  recurringId: string | null;
  transferAccountId?: string | null;
  payee?: string | undefined;
  memo?: string | undefined;
}

export function withoutConditions<T extends { conditions: unknown }>({
  conditions: _conditions,
  ...columns
}: T): Omit<T, 'conditions'> {
  return columns;
}
export const RULE_COLUMNS = withoutConditions(getTableColumns(schema.rules));
export const RECURRING_COLUMNS = withoutConditions(getTableColumns(schema.recurringTransactions));

export const TRANSFER_MATCH_DAYS = 5;

export const daysApart = (first: string, second: string) =>
  Math.abs(Date.parse(first) - Date.parse(second)) / MS_PER_DAY;

export interface LinkedAccount {
  id: string;
  externalId: string;
  bankLinkId: string;
  lastSyncedAt: string | null;
}

export interface PotAccountRow {
  id: string;
  potId: string;
  name: string;
  closed: boolean;
  createdAt: string;
}

export interface NewLinkedAccount {
  name: string;
  currency: string;
  bankLinkId: string;
  externalId: string;
}

export const id = () => crypto.randomUUID();

export function toIso<Time extends string | null>(value: Time): string | Extract<Time, null>;
export function toIso(value: string | null): string | null {
  return value === null
    ? null
    : new Date(value.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')).toISOString();
}

const asLiteral = (text: string): SQL => sql.raw(`'${text}'`);

export const SHOWN_PAYEE = sql<string>`case when ${schema.transactions.categoryId} = ${asLiteral(TRANSFER_CATEGORY_ID)} then ${asLiteral(TRANSFER_PAYEE)} else ${schema.transactions.payee} end`;

export function toTransaction(row: TransactionRow): Transaction {
  return withShownPayee({
    id: row.id,
    accountId: row.accountId,
    date: row.date,
    amount: row.amount,
    payee: row.payee,
    ...(row.bankPayee !== null && { bankPayee: row.bankPayee }),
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
    ...(row.pendingImportId !== null && { pendingImportId: row.pendingImportId }),
  });
}

export const pendingKey = ({ accountId, importId }: PendingKey) => `${accountId} ${importId}`;

export const ON_BOOKS = eq(schema.transactions.awaitingBank, false);

export const NEWEST_FIRST = [
  desc(schema.transactions.date),
  desc(schema.transactions.createdAt),
  desc(schema.transactions.id),
];

export type Cursor = NewestFirstCursor | OffsetCursor;

export const CURSOR_COLUMNS = 3;

export const encodeCursor = (parts: Cursor) =>
  Buffer.from(JSON.stringify(parts)).toString('base64url');

type NewestFirstCursor = [date: string, createdAt: string, id: string];
type OffsetCursor = [offset: number];

const isNewestFirstCursor = (parts: unknown[]): parts is NewestFirstCursor =>
  parts.length === CURSOR_COLUMNS && parts.every((part) => typeof part === 'string');

const isOffsetCursor = (parts: unknown[]): parts is OffsetCursor =>
  parts.length === 1 && Number.isSafeInteger(parts[0]) && Number(parts[0]) > 0;

function cursorParts(cursor: string): unknown[] {
  try {
    const parts: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    return Array.isArray(parts) ? parts : [];
  } catch {
    return [];
  }
}

export function decodeCursor(cursor: string, isKeyed: boolean): Cursor {
  const parts = cursorParts(cursor);
  if (isKeyed && isNewestFirstCursor(parts)) {
    return parts;
  }
  if (!isKeyed && isOffsetCursor(parts)) {
    return parts;
  }
  throw new BadRequestError('That page link is no longer valid');
}

export const SORT_COLUMNS: Record<
  Exclude<TransactionSort, 'date'>,
  SQL | typeof schema.transactions.amount
> = {
  amount: schema.transactions.amount,
  payee: sql`lower(${SHOWN_PAYEE})`,
  category: sql`lower(${schema.categories.name})`,
  account: sql`lower(${schema.accounts.name})`,
  memo: sql`lower(nullif(${schema.transactions.memo}, ''))`,
  note: sql`lower(nullif(${schema.transactions.note}, ''))`,
};

export interface TransactionOrder {
  sort?: TransactionSort | undefined;
  order?: SortOrder | undefined;
}

export const IMPORT_BATCH = 200;

export function requireOnBooks(transaction: TransactionRow): void {
  if (transaction.awaitingBank) {
    throw new BadRequestError('A transaction waiting for the bank’s can’t be a transfer yet');
  }
}

export const FIRST_KNOWN_PAYEE = sql<string>`coalesce(${schema.transactions.bankPayee}, ${schema.transactions.payee})`;

export const PART_PAYEE = sql<string>`coalesce(nullif(${schema.transactionSplits.payee}, ''), ${schema.transactions.payee})`;

export const wholePart = (part: PaymentPart): Split => ({
  ...part,
  payee: '',
  transferAccountId: null,
});
