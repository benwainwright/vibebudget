import { TRANSACTION_SORTS, type SortOrder, type TransactionSort } from '../types.ts';

export type QueryFieldKind = 'text' | 'money' | 'date' | 'month' | 'day' | 'direction' | 'flag';

export const QUERY_FIELDS = {
  payee: { kind: 'text', description: 'Who it was paid to or from, or a split part’s payee' },
  memo: { kind: 'text', description: 'The bank’s text, or what you typed in' },
  text: { kind: 'text', description: 'The payee or the memo' },
  note: { kind: 'text', description: 'Your own note' },
  tag: { kind: 'text', description: 'Any of its tags' },
  'payee.tag': { kind: 'text', description: 'Any of the tags its payee has, from the Payees page' },
  category: { kind: 'text', description: 'Its category, or a split’s; none for no category' },
  account: { kind: 'text', description: 'The account it’s in' },
  schedule: { kind: 'text', description: 'The scheduled transaction it’s linked to; none for none' },
  amount: { kind: 'money', description: 'How much, in or out, in pounds' },
  direction: { kind: 'direction', description: 'in or out' },
  date: { kind: 'date', description: 'The day, as YYYY-MM-DD, or e.g. today, last week, last 3 months' },
  month: { kind: 'month', description: 'The month, as YYYY-MM, or e.g. this month, last month' },
  day: { kind: 'day', description: 'The day of the month, 1 to 31' },
  settled: { kind: 'flag', description: 'yes once the bank has settled it, no while it’s pending' },
  split: { kind: 'flag', description: 'yes if it’s split across categories' },
} as const satisfies Record<string, { kind: QueryFieldKind; description: string }>;
export type QueryField = keyof typeof QUERY_FIELDS;

export const QUERY_OPERATORS = {
  '=': 'is',
  '!=': 'is not',
  '~': 'contains',
  '!~': 'doesn’t contain',
  '^': 'starts with',
  '~~': 'roughly matches',
  '<': 'is less than',
  '<=': 'is at most',
  '>': 'is more than',
  '>=': 'is at least',
  in: 'is one of a list',
} as const;
export type QueryOperator = keyof typeof QUERY_OPERATORS;

const TEXT_OPERATORS: QueryOperator[] = ['=', '!=', '~', '!~', '^', '~~', 'in'];
const ORDER_OPERATORS: QueryOperator[] = ['=', '!=', '<', '<=', '>', '>=', 'in'];

/** The operators that make sense for a field. */
export function operatorsFor(field: QueryField): QueryOperator[] {
  const { kind } = QUERY_FIELDS[field];
  if (kind === 'text') return TEXT_OPERATORS;
  if (kind === 'flag') return ['=', '!='];
  if (kind === 'direction') return ['=', '!=', 'in'];
  return ORDER_OPERATORS;
}

/** The fields a query can order by: the transaction table's columns. */
export const ORDER_FIELDS = TRANSACTION_SORTS;

export interface QueryOrder {
  field: TransactionSort;
  direction: SortOrder;
}

/** What a rule can set, in `set … where …`. */
export const RULE_SET_FIELDS = {
  category: 'The category to give what matches',
  payee: 'The name to rename the payee to',
  memo: 'The memo to give it, in place of the bank’s; "" clears it',
  transfer: 'The account to make it a transfer to or from',
} as const;
export type RuleSetField = keyof typeof RULE_SET_FIELDS;

export const QUERY_KEYWORDS = ['and', 'or', 'not', 'in', 'order', 'by', 'asc', 'desc', 'set', 'where'] as const;
export type Keyword = (typeof QUERY_KEYWORDS)[number];

export interface QueryToken {
  kind: 'word' | 'string' | 'operator' | 'open' | 'close' | 'list-open' | 'list-close' | 'comma' | 'unknown';
  /** The text as written. */
  text: string;
  /** What it says: a string without its quotes, a word as written. */
  value: string;
  start: number;
  end: number;
  /** A string with no closing quote. */
  unterminated?: boolean;
}

// Longest first, so `!=` isn't read as `!` then `=`.
const OPERATOR_TEXTS = Object.keys(QUERY_OPERATORS)
  .filter((operator) => operator !== 'in')
  .sort((a, b) => b.length - a.length);
const WORD_END = /[\s()"=!~^<>]/;
// In a list, a comma or closing bracket ends a word too.
export const LIST_WORD_END = /[\s()"=!~^<>,\]]/;

export const lower = (text: string) => text.toLowerCase();
export const isKeyword = (token: QueryToken | undefined, keyword: Keyword) => token?.kind === 'word' && lower(token.value) === keyword;

const BRACKETS: Partial<Record<string, QueryToken['kind']>> = { '(': 'open', ')': 'close' };

/** Reads a string from its opening quote. A backslash keeps the character after it as it is. */
function readString(text: string, start: number): QueryToken {
  let end = start + 1;
  let value = '';
  while (end < text.length && text.charAt(end) !== '"') {
    if (text.charAt(end) === '\\' && end + 1 < text.length) end++;
    value += text.charAt(end);
    end++;
  }
  const closed = end < text.length;
  if (closed) end++;
  return { kind: 'string', text: text.slice(start, end), value, start, end, ...(closed ? {} : { unterminated: true }) };
}

function readWord(text: string, start: number, ends: RegExp): QueryToken {
  let end = start;
  while (end < text.length && !ends.test(text.charAt(end))) end++;
  return tokenAt(text, 'word', start, end);
}

function tokenAt(text: string, kind: QueryToken['kind'], start: number, end: number): QueryToken {
  const written = text.slice(start, end);
  return { kind, text: written, value: written, start, end };
}

/** Reads a square bracket or comma that belongs to a list, or null when it doesn't. They only mean a list after `in`. */
function readListPart(text: string, start: number, previous: QueryToken | undefined, inList: boolean): QueryToken | null {
  const char = text.charAt(start);
  if (char === '[' && !inList && isKeyword(previous, 'in')) return tokenAt(text, 'list-open', start, start + 1);
  if (char === ']' && inList) return tokenAt(text, 'list-close', start, start + 1);
  return char === ',' && inList ? tokenAt(text, 'comma', start, start + 1) : null;
}

function readToken(text: string, start: number, previous: QueryToken | undefined, inList: boolean): QueryToken {
  const char = text.charAt(start);
  const bracket = BRACKETS[char];
  if (bracket) return tokenAt(text, bracket, start, start + 1);
  const listPart = readListPart(text, start, previous, inList);
  if (listPart) return listPart;
  if (char === '"') return readString(text, start);
  const operator = OPERATOR_TEXTS.find((candidate) => text.startsWith(candidate, start));
  if (operator) return tokenAt(text, 'operator', start, start + operator.length);
  if (char === '!') return tokenAt(text, 'unknown', start, start + 1);
  return readWord(text, start, inList ? LIST_WORD_END : WORD_END);
}

/** Splits a query into tokens. Never fails: what it can't read is an `unknown` token. */
export function tokenize(text: string): QueryToken[] {
  const tokens: QueryToken[] = [];
  let at = 0;
  let inList = false;
  while (at < text.length) {
    if (/\s/.test(text.charAt(at))) {
      at++;
      continue;
    }
    const token = readToken(text, at, tokens.at(-1), inList);
    tokens.push(token);
    if (token.kind === 'list-open') inList = true;
    if (token.kind === 'list-close') inList = false;
    at = token.end;
  }
  return tokens;
}

/** The field a word names, if it names one. */
export const fieldOf = (token: QueryToken | undefined): QueryField | null =>
  token?.kind === 'word' && Object.hasOwn(QUERY_FIELDS, lower(token.value)) ? (lower(token.value) as QueryField) : null;
