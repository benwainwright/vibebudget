import { describe, expect, it } from 'vitest';
import { parseCsv } from '#src/csv.ts';
import { parseMonzoExport } from '#src/statement.ts';

const BYTE_ORDER_MARK = '\u{FEFF}';

const HEADER =
  'Transaction ID,Date,Time,Type,Name,Emoji,Category,Amount,Currency,Local amount,Local currency,Notes and #tags,Address,Receipt,Description,Category split,Money Out,Money In';

describe('reading a bank’s export', () => {
  it('splits CSV, with quoted commas, quotes and line breaks', () => {
    expect(parseCsv('a,"b, c","say ""hi""",\r\n"two\nlines",x\n\n')).toEqual([
      ['a', 'b, c', 'say "hi"', ''],
      ['two\nlines', 'x'],
    ]);
    expect(parseCsv('last,row')).toEqual([['last', 'row']]);
    expect(parseCsv('ends,with,')).toEqual([['ends', 'with', '']]);
  });

  it('reads Monzo’s export: payee from the name or the description, and pot moves', () => {
    const text = [
      `${BYTE_ORDER_MARK}${HEADER}`,
      'tx_1,18/12/2017,13:45:17,Card payment,The Local,,Groceries,-11.25,GBP,-11.25,GBP,"Lunch, with Sam",,,DIVERSE UK,,-11.25,',
      'tx_2,05/01/2026,09:00:00,Faster payment,,,Income,1500,GBP,1500,GBP,,,,SALARY,,,1500',
      'tx_3,06/01/2026,09:00:00,Pot transfer,Savings Pot,,Savings,-20.00,GBP,-20.00,GBP,,,,,,-20.00,',
    ].join('\n');
    expect(parseMonzoExport(text)).toEqual([
      {
        importId: 'tx_1',
        date: '2017-12-18',
        amount: -1125,
        payee: 'The Local',
        memo: 'Lunch, with Sam',
        potTransfer: false,
      },
      {
        importId: 'tx_2',
        date: '2026-01-05',
        amount: 150_000,
        payee: 'SALARY',
        memo: '',
        potTransfer: false,
      },
      {
        importId: 'tx_3',
        date: '2026-01-06',
        amount: -2000,
        payee: 'Savings Pot',
        memo: '',
        potTransfer: true,
      },
    ]);

    expect(
      parseMonzoExport(
        'Transaction ID,Date,Type,Name,Amount,Description\ntx_1,1/2/2026,Card payment,,-1\n',
      ),
    ).toEqual([
      {
        importId: 'tx_1',
        date: '2026-02-01',
        amount: -100,
        payee: '',
        memo: '',
        potTransfer: false,
      },
    ]);
  });

  it('says when the file isn’t a Monzo export, or a row has no date', () => {
    expect(() => parseMonzoExport('Date,Amount\n2026-01-01,5')).toThrow(
      'That isn’t a Monzo export',
    );
    expect(() => parseMonzoExport('')).toThrow('That isn’t a Monzo export');
    expect(() =>
      parseMonzoExport(
        'Transaction ID,Date,Type,Name,Amount,Description\ntx_1,,Card payment,Shop,-1,\n',
      ),
    ).toThrow('Row 2 has no date');
  });
});

const row = (date: string) => `t1,${date},Card payment, Shop ,-1.50,SHOP 1`;

describe('a Monzo export', () => {
  const header = 'Transaction ID,Date,Type,Name,Amount,Description';

  it('reads any line endings, with or without one at the end', () => {
    for (const end of ['\n', '\r\n', '\r']) {
      const rows = parseMonzoExport([header, row('1/2/2026'), row('02/02/2026')].join(end));
      expect(rows.map(({ date, payee, memo }) => [date, payee, memo])).toEqual([
        ['2026-02-01', 'Shop', ''],
        ['2026-02-02', 'Shop', ''],
      ]);
      expect(parseMonzoExport([header, row('1/2/2026'), ''].join(end))).toHaveLength(1);
    }
  });

  it('wants a whole date', () => {
    for (const date of ['', '/2/2026', '1//2026', '1/2']) {
      expect(() => parseMonzoExport(`${header}\n${row(date)}`)).toThrow('Row 2 has no date');
    }
  });
});
