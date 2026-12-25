import { describe, expect, it } from 'vitest';
import { parseMonzoExport } from './index.ts';

describe('a Monzo export', () => {
  const header = 'Transaction ID,Date,Type,Name,Amount,Description';
  const row = (date: string, name = ' Shop ') => `t1,${date},Card payment,${name},-1.50,SHOP 1`;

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
    for (const date of ['', '/2/2026', '1//2026', '1/2'])
      expect(() => parseMonzoExport(`${header}\n${row(date)}`)).toThrow('Row 2 has no date');
  });
});
