import { z } from 'zod';
import type { Minor } from './money.ts';

/** What the history can be narrowed to: auto budget's runs, changes you made to the budget, or money moved between pots. */
export const HISTORY_SHOWS = ['all', 'auto', 'budget', 'pots'] as const;
export type HistoryShow = (typeof HISTORY_SHOWS)[number];

/** How you changed what's assigned: an amount typed in, money moved, or a whole month reset. */
export const BUDGET_MOVE_KINDS = ['assign', 'move', 'reset assigned', 'reset available'] as const;
export type BudgetMoveKind = (typeof BUDGET_MOVE_KINDS)[number];

/** What one category gained, or lost (negative), with its name then. */
export interface BudgetChange {
  name: string;
  amount: Minor;
}

/** The last entry of a page of history, which the next page follows on from. */
export interface HistoryCursor {
  before: string;
  beforeId: string;
}

export const historyQuerySchema = z
  .object({
    show: z.enum(HISTORY_SHOWS).default('all'),
    before: z.iso.datetime({ offset: true }).optional(),
    beforeId: z.string().min(1).optional(),
  })
  .refine((query) => (query.before === undefined) === (query.beforeId === undefined), 'Give both before and beforeId, or neither');
