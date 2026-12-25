import { hasText } from '#src/text.ts';
import { parseCsv } from './csv.ts';
import { parseMoney, type Minor } from './money.ts';
import { twoDigits, type IsoDate } from './month.ts';

export interface StatementRow {
  importId: string;
  date: IsoDate;
  amount: Minor;
  payee: string;
  memo: string;

  potTransfer: boolean;
}

export interface StatementFill {
  added: number;

  addedTotal: Minor;

  deleted: number;

  potMovesAdded: number;

  potMoves: number;

  startingBalanceChange: Minor;

  balance: Minor;
}

const MONZO_COLUMNS = ['Transaction ID', 'Date', 'Type', 'Name', 'Amount', 'Description'] as const;

const FIRST_ROW = 2;
const PARTS_IN_A_DATE = 3;

export function parseMonzoExport(text: string): StatementRow[] {
  const [header = [], ...rows] = parseCsv(text.replace(/^\u{FEFF}/u, ''));
  const column = Object.fromEntries(MONZO_COLUMNS.map((name) => [name, header.indexOf(name)])) as Record<
    (typeof MONZO_COLUMNS)[number],
    number
  >;
  if (Object.values(column).some((index) => index < 0)) {
    throw new Error('That isn’t a Monzo export. In the Monzo app, export your transactions as a CSV file.');
  }
  const notes = header.indexOf('Notes and #tags');
  return rows.map((cells, line) => {
    const cell = (index: number) => (cells.at(index) ?? '').trim();
    const [day, month, year] = cell(column.Date).split('/', PARTS_IN_A_DATE);
    if (!hasText(day) || !hasText(month) || !hasText(year)) {
      throw new Error(`Row ${String(line + FIRST_ROW)} has no date`);
    }
    return {
      importId: cell(column['Transaction ID']),
      date: `${year}-${twoDigits(month)}-${twoDigits(day)}`,
      amount: parseMoney(cell(column.Amount)),
      payee: cell(column.Name) || cell(column.Description),
      memo: notes === -1 ? '' : cell(notes),
      potTransfer: cell(column.Type) === 'Pot transfer',
    };
  });
}
