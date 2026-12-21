import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { migrationsFolder } from './helpers.ts';

/** Runs the migrations, in order, whose file names pass `which`. */
async function run(db: PGlite, which: (name: string) => boolean) {
  for (const name of readdirSync(migrationsFolder)
    .filter((file) => file.endsWith('.sql') && which(file))
    .sort()) {
    for (const statement of readFileSync(join(migrationsFolder, name), 'utf8').split('--> statement-breakpoint')) {
      await db.exec(statement);
    }
  }
}

describe('moving schedules’ dates into their queries', () => {
  it('adds the first date and, allowing for a late payment, the last', async () => {
    const db = new PGlite();
    const DATES = '0023_schedule_dates_in_query.sql';
    await run(db, (name) => name < DATES);
    await db.exec(`insert into recurring_transactions (id, name, frequency, sort_order, query, match_from, end_date) values
      ('a', 'Both', 'monthly', 0, 'payee ~ gym', '2026-01-01', '2026-06-30'),
      ('b', 'Or', 'weekly', 1, 'payee ~ a or payee ~ b', null, '2026-06-30'),
      ('c', 'Empty', 'quarterly', 2, '', '2026-01-01', null),
      ('d', 'Neither', 'monthly', 3, 'payee ~ shop', null, null),
      ('e', 'Fortnightly', 'fortnightly', 4, 'payee ~ x', null, '2026-06-30'),
      ('f', 'Yearly', 'yearly', 5, 'payee ~ y', null, '2026-06-30')`);
    await run(db, (name) => name >= DATES);
    const { rows } = await db.query<{ name: string; query: string }>('select name, query from recurring_transactions order by sort_order');
    expect(rows.map((row) => [row.name, row.query])).toEqual([
      ['Both', 'payee ~ gym and date >= 2026-01-01 and date <= 2026-07-07'],
      ['Or', '(payee ~ a or payee ~ b) and date <= 2026-07-03'],
      ['Empty', 'date >= 2026-01-01'],
      ['Neither', 'payee ~ shop'],
      ['Fortnightly', 'payee ~ x and date <= 2026-07-05'],
      ['Yearly', 'payee ~ y and date <= 2026-07-14'],
    ]);
    await db.close();
  });
});

describe('noting which memos you typed', () => {
  it('counts the ones on transactions typed in, and none from the bank', async () => {
    const db = new PGlite();
    const MEMOS = '0031_rule_memos.sql';
    await run(db, (name) => name < MEMOS);
    await db.exec(`insert into accounts (id, name, type) values ('a', 'Current', 'current');
      insert into transactions (id, account_id, date, amount, memo, source) values
      ('bank', 'a', '2026-12-01', -100, 'REF 1', 'bank'),
      ('blank', 'a', '2026-12-01', -100, '', 'manual'),
      ('typed', 'a', '2026-12-01', -100, 'With Sam', 'manual')`);
    await run(db, (name) => name >= MEMOS);
    const { rows } = await db.query('select id, memo_by_hand as mine from transactions order by id');
    expect(rows).toEqual([
      { id: 'bank', mine: false },
      { id: 'blank', mine: false },
      { id: 'typed', mine: true },
    ]);
    await db.close();
  });
});
