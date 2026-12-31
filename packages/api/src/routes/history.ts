import { declareResponseEtag } from '#src/app/answer-not-modified.ts';
import { historyQuerySchema, type BudgetChange, type BudgetMoveKind, type HistoryCursor, type Month, hasText } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { runRecord } from '#src/auto-budget/run-record.ts';
import type { AutoBudgetRunRecord } from '#src/auto-budget/types.ts';
import type { HistoryRow } from '#src/repository/history.ts';
import type { AppContext } from './context.ts';
import { HttpStatus } from '#src/http-status.ts';

export const HISTORY_PAGE_SIZE = 40;

export type HistoryEntry = { id: string; at: string } & (
  | { kind: 'auto'; run: AutoBudgetRunRecord }
  | { kind: 'budget'; month: Month; how: BudgetMoveKind; changes: BudgetChange[] }
  | { kind: 'pot'; name: string | null; amount: number; error: string | null }
);

function toEntry(row: HistoryRow, now: Date): HistoryEntry {
  const { id, at } = row;
  if (row.kind === 'auto') {
    return { id, at, kind: row.kind, run: runRecord(row.data, now) };
  }
  if (row.kind === 'budget') {
    const { month, how, changes } = row.data;
    return { id, at, kind: row.kind, month, how, changes: changes.map(({ name, amount }) => ({ name, amount })) };
  }
  return { id, at, kind: row.kind, ...row.data };
}

export function createHistoryRoutes({ repository, readNow: now }: AppContext) {
  return new Hono().get('/history', declareResponseEtag, zValidator('query', historyQuerySchema), async (request) => {
    const { show, before, beforeId } = request.req.valid('query');
    const after = hasText(before) && hasText(beforeId) ? { before, beforeId } : null;
    const rows = await repository.history.listHistory({ show, limit: HISTORY_PAGE_SIZE + 1, after });
    const page = rows.slice(0, HISTORY_PAGE_SIZE);
    const last = page.at(-1);
    const next: HistoryCursor | null = last && rows.length > page.length ? { before: last.at, beforeId: last.id } : null;
    return request.json({ entries: page.map((row) => toEntry(row, now())), next }, HttpStatus.Ok);
  });
}
