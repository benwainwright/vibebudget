import { pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import { accounts } from './bank.ts';
import { categories } from './categories.ts';

export const withdrawalCategories = pgTable(
  'withdrawal_categories',
  {
    accountId: text('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    fromMonth: text('from_month').notNull(),
    untilMonth: text('until_month'),
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.accountId, table.fromMonth] })],
);
