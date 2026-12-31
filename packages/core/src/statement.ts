import { hasText } from '#src/text.ts';
import { parseCsv } from './csv.ts';
import { parseMoney, type Minor } from './money.ts';
import { padToTwoDigits, type IsoDate } from './month.ts';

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

const NOTES = 'Notes and #tags';

const FIRST_ROW = 2;
const PARTS_IN_A_DATE = 3;

export function parseMonzoExport(text: string): StatementRow[] {
  const [header = [], ...rows] = parseCsv(text.replace(/^\u{FEFF}/u, ''));
  if (MONZO_COLUMNS.some((name) => !header.includes(name))) {
    throw new Error('That isn’t a Monzo export. In the Monzo app, export your transactions as a CSV file.');
  }
  return rows.map((cells, line) => {
    const readCell = (name: (typeof MONZO_COLUMNS)[number] | typeof NOTES) => (cells[header.indexOf(name)] ?? '').trim();
    const [day, month, year] = readCell('Date').split('/', PARTS_IN_A_DATE);
    if (!hasText(day) || !hasText(month) || !hasText(year)) {
      throw new Error(`Row ${String(line + FIRST_ROW)} has no date`);
    }
    return {
      importId: readCell('Transaction ID'),
      date: `${year}-${padToTwoDigits(month)}-${padToTwoDigits(day)}`,
      amount: parseMoney(readCell('Amount')),
      payee: readCell('Name') || readCell('Description'),
      memo: readCell(NOTES),
      potTransfer: readCell('Type') === 'Pot transfer',
    };
  });
}
