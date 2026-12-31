import type { AutoBudgetOutcome, AutoBudgetTrigger } from '#src/auto-budget/types.ts';
import { pgTable, text, integer, boolean, primaryKey, jsonb, timestamp } from 'drizzle-orm/pg-core';
import { TARGET_KINDS, TARGET_MODES, TARGET_UNITS, BUDGET_MOVE_KINDS, type BudgetChange, type ScenarioOverlay } from '@budget/core';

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

export const givenUp = pgTable(
  'given_up',
  {
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    month: text('month').notNull(),
    amount: integer('amount').notNull(),
  },
  (table) => [primaryKey({ columns: [table.categoryId, table.month] })],
);

export interface SavedBudgetChange extends BudgetChange {
  categoryId?: string;
}

export const budgetMoves = pgTable('budget_moves', {
  id: text('id').primaryKey(),
  month: text('month').notNull(),
  how: text('how', { enum: BUDGET_MOVE_KINDS }).notNull(),
  changes: jsonb('changes').$type<SavedBudgetChange[]>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
});

export const autoBudgetRuns = pgTable('auto_budget_runs', {
  id: text('id').primaryKey(),
  trigger: jsonb('trigger').$type<AutoBudgetTrigger>().notNull(),
  startedAt: timestamp('started_at', { withTimezone: true, mode: 'string' }).notNull(),
  finishedAt: timestamp('finished_at', { withTimezone: true, mode: 'string' }),
  outcome: jsonb('outcome').$type<AutoBudgetOutcome>(),
  error: text('error'),
});

export const scenarios = pgTable('scenarios', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  overlay: jsonb('overlay').$type<ScenarioOverlay>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
});
