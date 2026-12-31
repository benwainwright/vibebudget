import {
  requirePresent,
  type Month,
  type BudgetMoveKind,
  INCOME_CATEGORY_ID,
  type BudgetChange,
  type HistoryShow,
  type HistoryCursor,
  type Budgeted,
  APP_TIME_ZONE,
  getValue,
} from '@budget/core';
import * as schema from '#src/db/schema.ts';
import { inArray, type SQL, sql } from 'drizzle-orm';
import { createId } from './shared.ts';
import type { SavedRun } from '#src/auto-budget/run-record.ts';
import type { Database } from '#src/db/client.ts';

export type HistoryRow = { id: string; at: string } & (
  | { kind: 'auto'; data: SavedRun }
  | { kind: 'budget'; data: { month: Month; how: BudgetMoveKind; changes: BudgetChange[] } }
  | { kind: 'pot'; data: { name: string | null; amount: number; error: string | null } }
);

const { autoBudgetRuns: runs, budgetMoves: moves, potTransfers: pots, accounts } = schema;

type HistoryKind = Exclude<HistoryShow, 'all'>;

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

const MOVED_BY_NO_RUN = sql`not exists (
  select 1 from ${runs}
  where ${pots.createdAt} between ${runs.startedAt} - interval '5 seconds' and ${runs.finishedAt} + interval '5 seconds'
  and ${runs.outcome} -> 'pots' -> 'moves' @> jsonb_build_array(jsonb_build_object('amount', ${pots.amount}))
)`;

interface NewestOfInput {
  historySource: HistorySource;
  where: SQL;
  limit: number;
  after: HistoryCursor | null;
}

function selectNewest({ historySource: { kind, from, data, id: rowId, at }, where, limit, after }: NewestOfInput): SQL {
  const afterCursor = after ? sql`(${at}, ${rowId}) < (${after.before}::timestamptz, ${after.beforeId})` : EVERYTHING;
  return sql`(
    select ${sql.raw(`'${kind}'`)} as kind, ${rowId} as id, ${at} as at, ${data} as data
    from ${from}
    where ${where} and ${afterCursor}
    order by ${at} desc, ${rowId} desc
    limit ${limit}
  )`;
}

interface RecordBudgetMoveInput {
  month: Month;
  how: BudgetMoveKind;
  sides: readonly (readonly [string, number])[];
  now: Date;
}

export class HistoryStore {
  public constructor(private readonly database: Database) {}

  public async recordBudgetMove({ month, how, sides, now }: RecordBudgetMoveInput): Promise<void> {
    const moved = sides.filter(([categoryId, amount]) => categoryId !== INCOME_CATEGORY_ID && amount !== 0);
    if (moved.length === 0) {
      return;
    }
    const { categories } = schema;
    const ids = moved.map(([categoryId]) => categoryId);
    const rows = await this.database
      .select({ id: categories.id, name: categories.name })
      .from(categories)
      .where(inArray(categories.id, ids));
    const names = new Map(rows.map((row) => [row.id, row.name]));
    const changes = moved.map(([categoryId, amount]) => ({ categoryId, name: requirePresent(names.get(categoryId)), amount }));
    await this.database.insert(schema.budgetMoves).values({ id: createId(), month, how, changes, createdAt: now.toISOString() });
  }

  public async listHistory({
    show,
    limit,
    after,
  }: {
    show: HistoryShow;
    limit: number;
    after: HistoryCursor | null;
  }): Promise<HistoryRow[]> {
    const shown =
      show === 'all'
        ? [
            selectNewest({ historySource: SOURCES.auto, where: EVERYTHING, limit, after }),
            selectNewest({ historySource: SOURCES.budget, where: EVERYTHING, limit, after }),
            selectNewest({ historySource: SOURCES.pots, where: MOVED_BY_NO_RUN, limit, after }),
          ]
        : [selectNewest({ historySource: getValue(SOURCES, show), where: EVERYTHING, limit, after })];
    const result = await this.database.execute<HistoryRow>(sql`
      select kind, id, to_char(at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as at, data
      from (${sql.join(shown, sql` union all `)}) as history
      order by history.at desc, history.id desc
      limit ${limit}
    `);
    return result.rows;
  }

  public async listBudgetedSince(from: Month): Promise<Budgeted[]> {
    const { categories } = schema;
    const result = await this.database.execute<Pick<Budgeted, keyof Budgeted>>(sql`
      select to_char(at at time zone ${APP_TIME_ZONE}, 'YYYY-MM-DD') as date, month, category_id as "categoryId", sum(amount)::int as amount
      from (
        select ${runs.startedAt} as at, step ->> 'month' as month, step ->> 'categoryId' as category_id, (step ->> 'amount')::int as amount
        from ${runs}, jsonb_array_elements(${runs.outcome} -> 'steps') as step
        union all
        select ${moves.createdAt}, ${moves.month}, ${categories.id}, (change ->> 'amount')::int
        from ${moves}, jsonb_array_elements(${moves.changes}) as change
        join ${categories} on ${categories.id} = coalesce(
          change ->> 'categoryId',
          (select min(named.id) from ${categories} as named where named.name = change ->> 'name')
        )
      ) as budgeted
      where month >= ${from}
      group by 1, 2, 3
      having sum(amount) <> 0
      order by 1
    `);
    return result.rows;
  }
}
