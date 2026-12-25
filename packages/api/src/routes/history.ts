import { historyQuerySchema, type BudgetChange, type BudgetMoveKind, type HistoryCursor, type Month } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { runRecord, type AutoBudgetRunRecord } from '../auto-budget/index.ts';
import type { HistoryRow } from '../repository/index.ts';
import type { AppContext } from './context.ts';
import { HttpStatus } from '../http-status.ts';

/** How many entries each page of the history has. */
export const HISTORY_PAGE_SIZE = 40;

/** Something that happened: a run of auto budget, a change you made to the budget, or money moved to or from a pot. */
export type HistoryEntry = { id: string; at: string } & (
  | { kind: 'auto'; run: AutoBudgetRunRecord }
  | { kind: 'budget'; month: Month; how: BudgetMoveKind; changes: BudgetChange[] }
  /** The pot's name if the app knows it. The amount is positive into the pot, and `error` says why if it couldn't be moved. */
  | { kind: 'pot'; name: string | null; amount: number; error: string | null }
);

function entry(row: HistoryRow, now: Date): HistoryEntry {
  const { id, at } = row;
  if (row.kind === 'auto') return { id, at, kind: row.kind, run: runRecord(row.data, now) };
  if (row.kind === 'budget') return { id, at, kind: row.kind, ...row.data };
  return { id, at, kind: row.kind, ...row.data };
}

/** What auto budget did, the changes you made to the budget, and the moves between pots. */
export function historyRoutes({ repository, now }: AppContext) {
  return new Hono().get('/history', zValidator('query', historyQuerySchema), async (c) => {
    const { show, before, beforeId } = c.req.valid('query');
    const after = before && beforeId ? { before, beforeId } : null;
    // One more than a page, to tell whether there are any after it.
    const rows = await repository.history.history(show, HISTORY_PAGE_SIZE + 1, after);
    const page = rows.slice(0, HISTORY_PAGE_SIZE);
    const last = page.at(-1);
    const next: HistoryCursor | null = rows.length > page.length && last ? { before: last.at, beforeId: last.id } : null;
    return c.json({ entries: page.map((row) => entry(row, now())), next }, HttpStatus.Ok);
  });
}
