import * as schema from '#src/db/schema.ts';

export const EXPORT_FORMAT = 'budget-export';
export const EXPORT_VERSION = 1;

export const TABLES = {
  accounts: schema.accounts,
  categoryGroups: schema.categoryGroups,
  categories: schema.categories,
  withdrawalCategories: schema.withdrawalCategories,
  assignments: schema.assignments,
  categoryTargets: schema.categoryTargets,
  targetSnoozes: schema.targetSnoozes,
  givenUp: schema.givenUp,
  rules: schema.rules,
  recurringTransactions: schema.recurringTransactions,
  paymentChanges: schema.paymentChanges,
  transactions: schema.transactions,
  settledPayments: schema.settledPayments,
  transactionSplits: schema.transactionSplits,
  deletedImports: schema.deletedImports,
  settings: schema.settings,
  payeeTags: schema.payeeTags,
  potTransfers: schema.potTransfers,
  budgetMoves: schema.budgetMoves,
  scenarios: schema.scenarios,
} as const;

export type TableName = keyof typeof TABLES;
export type Row = Record<string, unknown>;
export type Rows = { [Name in TableName]: Row[] };

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: number;
  exportedAt: string;
  tables: Rows;
}

export type ImportSummary = { [Name in TableName]: number };
