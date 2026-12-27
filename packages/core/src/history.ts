import { z } from 'zod';
import type { Minor } from './money.ts';

export const HISTORY_SHOWS = ['all', 'auto', 'budget', 'pots'] as const;
export type HistoryShow = (typeof HISTORY_SHOWS)[number];

export const BUDGET_MOVE_KINDS = [
  'assign',
  'move',
  'reset assigned',
  'reset available',
  'reset overfunded',
] as const;
export type BudgetMoveKind = (typeof BUDGET_MOVE_KINDS)[number];

export interface BudgetChange {
  name: string;
  amount: Minor;
}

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
  .refine(
    (query) => (query.before === undefined) === (query.beforeId === undefined),
    'Give both before and beforeId, or neither',
  );
