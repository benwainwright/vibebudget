import {
  type Month,
  type BudgetMoveKind,
  INCOME_CATEGORY_ID,
  type BudgetChange,
  type HistoryShow,
  type HistoryCursor,
  type Budgeted,
  APP_TIME_ZONE,
} from '@budget/core';
import * as schema from '../db/schema.ts';
import { inArray, type SQL, sql } from 'drizzle-orm';
import { id } from './shared.ts';
import type { SavedRun } from '../auto-budget/index.ts';
import type { Database } from '../db/client.ts';

/** Something in the history, as the database gives it. */
export type HistoryRow = { id: string; at: string } & (
  | { kind: 'auto'; data: SavedRun }
  | { kind: 'budget'; data: { month: Month; how: BudgetMoveKind; changes: BudgetChange[] } }
  | { kind: 'pot'; data: { name: string | null; amount: number; error: string | null } }
);

const { autoBudgetRuns: runs, budgetMoves: moves, potTransfers: pots, accounts } = schema;

type HistoryKind = Exclude<HistoryShow, 'all'>;

/** Where one kind of the history's entries is kept. */
interface HistorySource {
  kind: HistoryRow['kind'];
  from: SQL;
  data: SQL;
  id: SQL;
  at: SQL;
}

const SOURCES: Record<HistoryKind, HistorySource> = {
  auto: {
    kind: 'auto',
    from: sql`${runs}`,
    data: sql`jsonb_build_object('id', ${runs.id}, 'trigger', ${runs.trigger}, 'startedAt', ${runs.startedAt}, 'finishedAt', ${runs.finishedAt}, 'outcome', ${runs.outcome}, 'error', ${runs.error})`,
    id: sql`${runs.id}`,
    at: sql`${runs.startedAt}`,
  },
  budget: {
    kind: 'budget',
    from: sql`${moves}`,
    data: sql`jsonb_build_object('month', ${moves.month}, 'how', ${moves.how}, 'changes', ${moves.changes})`,
    id: sql`${moves.id}`,
    at: sql`${moves.createdAt}`,
  },
  pots: {
    kind: 'pot',
    from: sql`${pots} left join ${accounts} on ${accounts.externalId} = ${pots.potId}`,
    data: sql`jsonb_build_object('name', ${accounts.name}, 'amount', ${pots.amount}, 'error', ${pots.error})`,
    id: sql`${pots.id}`,
    at: sql`${pots.createdAt}`,
  },
};

const EVERYTHING = sql`true`;

/**
 * Pot moves no run of auto budget made, as a run lists its own. The app's clock
 * times a run and the database's times its moves, so they can differ a little.
 */
const MOVED_BY_NO_RUN = sql`not exists (
  select 1 from ${runs}
  where ${pots.createdAt} between ${runs.startedAt} - interval '5 seconds' and ${runs.finishedAt} + interval '5 seconds'
  and ${runs.outcome} -> 'pots' -> 'moves' @> jsonb_build_array(jsonb_build_object('amount', ${pots.amount}))
)`;

/** One kind's own newest rows, so the rest of its table isn't read. */
function newestOf({ kind, from, data, id: rowId, at }: HistorySource, where: SQL, limit: number, after: HistoryCursor | null): SQL {
  const isAfter = after ? sql`(${at}, ${rowId}) < (${after.before}::timestamptz, ${after.beforeId})` : EVERYTHING;
  return sql`(
    select ${sql.raw(`'${kind}'`)} as kind, ${rowId} as id, ${at} as at, ${data} as data
    from ${from}
    where ${where} and ${isAfter}
    order by ${at} desc, ${rowId} desc
    limit ${limit}
  )`;
}

/** What has happened to the budget and the pots. */
export class HistoryStore {
  constructor(private readonly db: Database) {}

  /**
   * Notes a change you made to what's assigned: how much each category
   * gained, or lost (negative). Ready to Assign's side isn't kept, as it's
   * whatever the others don't add up to. Nothing is noted if nothing changed.
   */
  async recordBudgetMove(month: Month, how: BudgetMoveKind, sides: readonly (readonly [string, number])[], now: Date): Promise<void> {
    const moved = sides.filter(([categoryId, amount]) => categoryId !== INCOME_CATEGORY_ID && amount !== 0);
    if (moved.length === 0) return;
    const { categories } = schema;
    const ids = moved.map(([categoryId]) => categoryId);
    const rows = await this.db.select({ id: categories.id, name: categories.name }).from(categories).where(inArray(categories.id, ids));
    const names = new Map(rows.map((row) => [row.id, row.name]));
    const changes = moved.map(([categoryId, amount]): BudgetChange => ({ name: names.get(categoryId) as string, amount }));
    await this.db.insert(schema.budgetMoves).values({ id: id(), month, how, changes, createdAt: now.toISOString() });
  }

  /**
   * Up to `limit` things that happened, newest first, from just before `after`.
   * With everything shown, pot moves made by a run of auto budget are left
   * out, as the run lists them itself.
   */
  async history(show: HistoryShow, limit: number, after: HistoryCursor | null): Promise<HistoryRow[]> {
    const shown =
      show === 'all'
        ? [
            newestOf(SOURCES.auto, EVERYTHING, limit, after),
            newestOf(SOURCES.budget, EVERYTHING, limit, after),
            newestOf(SOURCES.pots, MOVED_BY_NO_RUN, limit, after),
          ]
        : [newestOf(SOURCES[show], EVERYTHING, limit, after)];
    const result = await this.db.execute(sql`
      select kind, id, to_char(at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as at, data
      from (${sql.join(shown, sql` union all `)}) as history
      order by history.at desc, history.id desc
      limit ${limit}
    `);
    return (result as { rows: HistoryRow[] }).rows;
  }

  /**
   * What was budgeted on each day for the months from `from`, by auto budget
   * or by you, oldest first. Changes made before they were recorded, and runs
   * since cleared away, are missing. Yours are recorded by the category's
   * name, so those made before it was renamed are missing too.
   */
  async budgetedSince(from: Month): Promise<Budgeted[]> {
    const { categories } = schema;
    const result = await this.db.execute(sql`
      select to_char(at at time zone ${APP_TIME_ZONE}, 'YYYY-MM-DD') as date, month, category_id as "categoryId", sum(amount)::int as amount
      from (
        select ${runs.startedAt} as at, step ->> 'month' as month, step ->> 'categoryId' as category_id, (step ->> 'amount')::int as amount
        from ${runs}, jsonb_array_elements(${runs.outcome} -> 'steps') as step
        union all
        select ${moves.createdAt}, ${moves.month}, ${categories.id}, (change ->> 'amount')::int
        from ${moves}, jsonb_array_elements(${moves.changes}) as change
        join ${categories} on ${categories.name} = change ->> 'name'
      ) as budgeted
      where month >= ${from}
      group by 1, 2, 3
      having sum(amount) <> 0
      order by 1
    `);
    return (result as { rows: Budgeted[] }).rows;
  }
}
