import { PGlite } from '@electric-sql/pglite';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { describe, expect, it } from 'bun:test';
import journal from '#drizzle/meta/_journal.json';
import { migrationsFolder } from '#test/support/migrations-folder.ts';

async function run(database: PGlite, isWanted: (name: string) => boolean) {
  const wanted = readMigrationFiles({ migrationsFolder }).filter((_migration, index) =>
    isWanted(`${String(journal.entries.at(index)?.tag)}.sql`),
  );
  const statements = wanted.flatMap((migration) => migration.sql);
  for (const statement of statements) {
    await database.exec(statement);
  }
}

describe('moving schedules’ dates into their queries', () => {
  it('adds the first date and, allowing for a late payment, the last', async () => {
    const database = new PGlite();
    const DATES = '0023_schedule_dates_in_query.sql';
    await run(database, (name) => name < DATES);
    await database.exec(`insert into recurring_transactions (id, name, frequency, sort_order, query, match_from, end_date) values
      ('a', 'Both', 'monthly', 0, 'payee ~ gym', '2026-01-01', '2026-06-30'),
      ('b', 'Or', 'weekly', 1, 'payee ~ a or payee ~ b', null, '2026-06-30'),
      ('c', 'Empty', 'quarterly', 2, '', '2026-01-01', null),
      ('d', 'Neither', 'monthly', 3, 'payee ~ shop', null, null),
      ('e', 'Fortnightly', 'fortnightly', 4, 'payee ~ x', null, '2026-06-30'),
      ('f', 'Yearly', 'yearly', 5, 'payee ~ y', null, '2026-06-30')`);
    await run(database, (name) => name >= DATES);
    const { rows } = await database.query<{ name: string; query: string }>(
      'select name, query from recurring_transactions order by sort_order',
    );
    expect(rows.map((row) => [row.name, row.query])).toEqual([
      ['Both', 'payee ~ gym and date >= 2026-01-01 and date <= 2026-07-07'],
      ['Or', '(payee ~ a or payee ~ b) and date <= 2026-07-03'],
      ['Empty', 'date >= 2026-01-01'],
      ['Neither', 'payee ~ shop'],
      ['Fortnightly', 'payee ~ x and date <= 2026-07-05'],
      ['Yearly', 'payee ~ y and date <= 2026-07-14'],
    ]);
    await database.close();
  });
});

describe('noting which memos you typed', () => {
  it('counts the ones on transactions typed in, and none from the bank', async () => {
    const database = new PGlite();
    const MEMOS = '0031_rule_memos.sql';
    await run(database, (name) => name < MEMOS);
    await database.exec(`insert into accounts (id, name, type) values ('a', 'Current', 'current');
      insert into transactions (id, account_id, date, amount, memo, source) values
      ('bank', 'a', '2026-12-01', -100, 'REF 1', 'bank'),
      ('blank', 'a', '2026-12-01', -100, '', 'manual'),
      ('typed', 'a', '2026-12-01', -100, 'With Sam', 'manual')`);
    await run(database, (name) => name >= MEMOS);
    const { rows } = await database.query('select id, memo_by_hand as mine from transactions order by id');
    expect(rows).toEqual([
      { id: 'bank', mine: false },
      { id: 'blank', mine: false },
      { id: 'typed', mine: true },
    ]);
    await database.close();
  });
});

describe('linking only to Monzo', () => {
  it('keeps Monzo’s links, and unlinks accounts linked through anything else without losing them', async () => {
    const database = new PGlite();
    const MONZO_ONLY = '0038_monzo_only.sql';
    await run(database, (name) => name < MONZO_ONLY);
    await database.exec(`insert into bank_links (id, provider, requisition_id, institution_id, institution_name, status, history_days) values
      ('m', 'monzo', 'user_1', 'monzo', 'Monzo', 'linked', 90),
      ('o', 'other', 'req', 'OTHER', 'Another bank', 'linked', 90);
      insert into bank_tokens (bank_link_id, encrypted) values ('m', 'sealed');
      insert into accounts (id, name, type, bank_link_id, external_id) values
      ('a', 'Monzo', 'current', 'm', 'acc_1'),
      ('b', 'Other', 'current', 'o', 'ext');
      insert into transactions (id, account_id, date, amount, source) values
      ('t', 'b', '2026-12-01', -100, 'bank')`);
    await run(database, (name) => name >= MONZO_ONLY);
    const rows = async (query: string) => {
      const { rows } = await database.query(query);
      return rows;
    };
    expect(await rows('select id, external_id, status from bank_links')).toEqual([{ id: 'm', external_id: 'user_1', status: 'linked' }]);
    expect(await rows('select bank_link_id from bank_tokens')).toEqual([{ bank_link_id: 'm' }]);
    expect(await rows('select id, bank_link_id from accounts order by id')).toEqual([
      { id: 'a', bank_link_id: 'm' },
      { id: 'b', bank_link_id: null },
    ]);
    expect(await rows('select id from transactions')).toEqual([{ id: 't' }]);
    await database.close();
  });
});

const LEDGER_ROW = { category_id: null, mine: false, awaiting_bank: false, paired: false, pending: true };

describe('putting pending payments in the ledger', () => {
  it('pairs them with what was typed in, and leaves out ones you deleted', async () => {
    const database = new PGlite();
    const IN_LEDGER = '0042_pending_in_ledger.sql';
    await run(database, (name) => name < IN_LEDGER);
    await database.exec(`insert into accounts (id, name, type) values ('a', 'Current', 'current');
      insert into pending_transactions (account_id, import_id, date, amount, payee, bank_payee, memo, category_id, chosen) values
      ('a', 'plain', '2026-12-10', -100, 'Shop', null, 'card', 'food', false),
      ('a', 'chosen', '2026-12-10', -200, 'Shop', 'SHOP 1', '', 'food', true),
      ('a', 'transfer', '2026-12-10', -300, 'Cash', null, '', 'transfer', true),
      ('a', 'typed', '2026-12-11', -410, 'Lunch', 'PRET', 'card', null, false),
      ('a', 'other-amount', '2026-12-11', -510, 'TESCO', null, '', null, false),
      ('a', 'known', '2026-12-12', -600, 'Known', null, '', null, false),
      ('a', 'deleted', '2026-12-12', -700, 'Deleted', null, '', null, false);
      insert into deleted_imports (account_id, import_id) values ('a', 'deleted');
      insert into transactions (id, account_id, date, amount, payee, memo, category_id, source, import_id, awaiting_bank, pending_import_id) values
      ('lunch', 'a', '2026-12-10', -400, 'Pret', '', 'food', 'manual', null, true, 'typed'),
      ('split', 'a', '2026-12-10', -500, 'Tesco', '', 'split', 'manual', null, true, 'other-amount'),
      ('waiting', 'a', '2026-12-10', -900, 'Later', '', null, 'manual', null, true, null),
      ('here', 'a', '2026-12-12', -600, 'Known', '', null, 'bank', 'known', false, null)`);
    await run(database, (name) => name >= IN_LEDGER);
    const { rows } = await database.query(
      `select payee, bank_payee, amount, category_id, category_by_hand as mine, import_id, awaiting_bank, paired, pending
       from transactions order by amount desc, payee`,
    );
    const waits = { import_id: null, awaiting_bank: true, pending: false };
    expect(rows).toEqual([
      { ...LEDGER_ROW, payee: 'Shop', bank_payee: 'Shop', amount: -100, import_id: 'plain', category_id: 'food' },
      { ...LEDGER_ROW, payee: 'Shop', bank_payee: 'SHOP 1', amount: -200, import_id: 'chosen', category_id: 'food', mine: true },
      { ...LEDGER_ROW, payee: 'Cash', bank_payee: 'Cash', amount: -300, import_id: 'transfer' },
      { ...LEDGER_ROW, payee: 'Pret', bank_payee: 'PRET', amount: -410, import_id: 'typed', category_id: 'food', paired: true },
      { ...LEDGER_ROW, payee: 'Tesco', bank_payee: null, amount: -500, ...waits, category_id: 'split' },
      { ...LEDGER_ROW, payee: 'TESCO', bank_payee: 'TESCO', amount: -510, import_id: 'other-amount' },
      { ...LEDGER_ROW, payee: 'Known', bank_payee: null, amount: -600, import_id: 'known', pending: false },
      { ...LEDGER_ROW, payee: 'Later', bank_payee: null, amount: -900, ...waits },
    ]);
    await database.close();
  });
});
