import { pgTable, text, integer, boolean, jsonb, primaryKey } from 'drizzle-orm/pg-core';
import type { Condition, Frequency, PaymentPart } from '@budget/core';
import { accounts } from './bank.ts';

export const rules = pgTable('rules', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  enabled: boolean('enabled').notNull().default(true),
  query: text('query').notNull().default(''),
  conditions: jsonb('conditions').$type<Condition[]>(),
  categoryId: text('category_id'),
  transferAccountId: text('transfer_account_id').references(() => accounts.id, {
    onDelete: 'set null',
  }),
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
