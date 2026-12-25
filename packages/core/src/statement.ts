import { parseMoney, type Minor } from './money.ts';
import { twoDigits, type IsoDate } from './month.ts';

/** A transaction in a bank's export, to compare with the app's. */
export interface StatementRow {
  /** The bank's own id for it, as the app keeps it. */
  importId: string;
  date: IsoDate;
  amount: Minor;
  payee: string;
  memo: string;
  /** Money moved between the account and one of its pots. */
  potTransfer: boolean;
}

/** What comparing an account with its bank's export did. */
export interface StatementFill {
  /** Transactions in the export the app didn't have, now added. */
  added: number;
  /** What they came to. */
  addedTotal: Minor;
  /** Ones in the export you'd deleted from the app, left out. */
  deleted: number;
  /** Moves to and from pots in the export the app didn't have, now added. */
  potMovesAdded: number;
  /** Ones left out, when not asked for. */
  potMoves: number;
  /** How much the starting balance changed by, so the balance still matches the bank's. */
  startingBalanceChange: Minor;
  /** The account's balance now. */
  balance: Minor;
}

/** Splits CSV text into rows of fields, allowing quoted fields with commas, quotes and line breaks in them. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index] as string;
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index++;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += char;
  }
  if (field !== '' || row.length > 0) rows.push([...row, field]);
  return rows.filter((cells) => cells.some((cell) => cell !== ''));
}

const MONZO_COLUMNS = ['Transaction ID', 'Date', 'Type', 'Name', 'Amount', 'Description'] as const;

/** Which line of the file the first transaction is on, after the headings. */
const FIRST_ROW = 2;

/**
 * Reads the CSV that Monzo's app exports for an account. Throws, saying why,
 * when the file isn't one.
 */
export function parseMonzoExport(text: string): StatementRow[] {
  const [header = [], ...rows] = parseCsv(text.replace(/^\uFEFF/, ''));
  const column = Object.fromEntries(MONZO_COLUMNS.map((name) => [name, header.indexOf(name)])) as Record<
    (typeof MONZO_COLUMNS)[number],
    number
  >;
  if (Object.values(column).some((index) => index < 0)) {
    throw new Error('That isn’t a Monzo export. In the Monzo app, export your transactions as a CSV file.');
  }
  const notes = header.indexOf('Notes and #tags');
  return rows.map((cells, line) => {
    const cell = (index: number) => (cells[index] ?? '').trim();
    const [day, month, year] = cell(column.Date).split('/');
    if (!day || !month || !year) throw new Error(`Row ${String(line + FIRST_ROW)} has no date`);
    return {
      importId: cell(column['Transaction ID']),
      date: `${year}-${twoDigits(month)}-${twoDigits(day)}`,
      amount: parseMoney(cell(column.Amount)),
      payee: cell(column.Name) || cell(column.Description),
      memo: notes < 0 ? '' : cell(notes),
      potTransfer: cell(column.Type) === 'Pot transfer',
    };
  });
}
