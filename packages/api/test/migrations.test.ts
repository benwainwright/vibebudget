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
