import { hasText } from '#src/text.ts';
import { getValue, findValueIfKnown, isAnyOf, isKeyOf } from '#src/lookup.ts';
import type { SortOrder, TransactionSort } from '#src/types.ts';

export { TRANSACTION_SORTS as ORDER_FIELDS } from '#src/types.ts';

export type QueryFieldKind = 'text' | 'money' | 'date' | 'month' | 'day' | 'direction' | 'flag';

export const QUERY_FIELDS = {
  payee: { kind: 'text', description: 'Who it was paid to or from, or a split part’s payee' },
  memo: { kind: 'text', description: 'The bank’s text, or what you typed in' },
  text: { kind: 'text', description: 'The payee or the memo' },
  note: { kind: 'text', description: 'Your own note' },
  tag: { kind: 'text', description: 'Any of its tags' },
  'payee.tag': { kind: 'text', description: 'Any of the tags its payee has, from the Payees page' },
  category: { kind: 'text', description: 'Its category, or a split’s; none for no category' },
  account: { kind: 'text', description: 'The account it’s in; all for every account' },
  schedule: { kind: 'text', description: 'The scheduled payment it’s linked to; none for none' },
  amount: { kind: 'money', description: 'How much, in or out, in pounds' },
  direction: { kind: 'direction', description: 'in or out' },
  date: { kind: 'date', description: 'The day, as YYYY-MM-DD, or e.g. today, last week, last 3 months' },
  month: { kind: 'month', description: 'The month, as YYYY-MM, or e.g. this month, last month' },
  day: { kind: 'day', description: 'The day of the month, 1 to 31' },
  settled: { kind: 'flag', description: 'yes once the bank has settled it, no while it’s pending' },
  split: { kind: 'flag', description: 'yes if it’s split across categories' },
  transfer: { kind: 'flag', description: 'yes if it only moves money between your accounts, no to leave those out' },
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

export function listOperatorsFor(field: QueryField): QueryOperator[] {
  const { kind } = getValue(QUERY_FIELDS, field);
  if (kind === 'text') {
    return TEXT_OPERATORS;
  }
  if (kind === 'flag') {
    return ['=', '!='];
  }
  if (kind === 'direction') {
    return ['=', '!=', 'in'];
  }
  return ORDER_OPERATORS;
}

export const EMPTY_TESTS = {
  'is empty': 'has nothing in it',
  'is not empty': 'has something in it',
} as const;

const EMPTIABLE_FIELDS = [
  'payee',
  'memo',
  'text',
  'note',
  'tag',
  'payee.tag',
  'category',
  'schedule',
] as const satisfies readonly QueryField[];
export type EmptiableField = (typeof EMPTIABLE_FIELDS)[number];

export const canBeEmpty = (field: QueryField): field is EmptiableField => isAnyOf(EMPTIABLE_FIELDS, field);

export interface QueryOrder {
  field: TransactionSort;
  direction: SortOrder;
}

export const RULE_SET_FIELDS = {
  category: 'The category to give what matches',
  payee: 'The name to rename the payee to',
  memo: 'The memo to give it, in place of the bank’s; "" clears it',
  transfer: 'The account to make it a transfer to or from',
} as const;
export type RuleSetField = keyof typeof RULE_SET_FIELDS;

export const QUERY_KEYWORDS = ['and', 'or', 'not', 'in', 'is', 'empty', 'order', 'by', 'asc', 'desc', 'set', 'where'] as const;
export type Keyword = (typeof QUERY_KEYWORDS)[number];

export interface QueryToken {
  kind: 'word' | 'string' | 'operator' | 'open' | 'close' | 'list-open' | 'list-close' | 'comma' | 'unknown';
  text: string;
  value: string;
  start: number;
  end: number;
  unterminated?: boolean;
}

const OPERATOR_TEXTS = Object.keys(QUERY_OPERATORS)
  .filter((operator) => operator !== 'in')
  .toSorted((first, second) => second.length - first.length);
const WORD_END = /[\s()"=!~^<>]/;

export const LIST_WORD_END = /[\s()"=!~^<>,\]]/;

export const toLowerCase = (text: string) => text.toLowerCase();
export const isKeyword = (token: QueryToken | undefined, keyword: Keyword) =>
  token?.kind === 'word' && toLowerCase(token.value) === keyword;

const BRACKETS: Partial<Record<string, QueryToken['kind']>> = { '(': 'open', ')': 'close' };

function readString(text: string, start: number): QueryToken {
  let end = start + 1;
  let value = '';
  while (end < text.length && text.charAt(end) !== '"') {
    if (text.charAt(end) === '\\' && end + 1 < text.length) {
      end++;
    }
    value += text.charAt(end);
    end++;
  }
  const isClosed = end < text.length;
  if (isClosed) {
    end++;
  }
  return { kind: 'string', text: text.slice(start, end), value, start, end, ...(!isClosed && { unterminated: true }) };
}

function readWord({ text, start, ends }: { text: string; start: number; ends: RegExp }): QueryToken {
  let end = start;
  while (end < text.length && !ends.test(text.charAt(end))) {
    end++;
  }
  return buildToken({ text, kind: 'word', start, end });
}

function buildToken({ text, kind, start, end }: { text: string; kind: QueryToken['kind']; start: number; end: number }): QueryToken {
  const written = text.slice(start, end);
  return { kind, text: written, value: written, start, end };
}

interface ReadListPartInput {
  text: string;
  start: number;
  previous: QueryToken | undefined;
  inList: boolean;
}

function readListPart({ text, start, previous, inList }: ReadListPartInput): QueryToken | null {
  const char = text.charAt(start);
  if (char === '[' && !inList && isKeyword(previous, 'in')) {
    return buildToken({ text, kind: 'list-open', start, end: start + 1 });
  }
  if (char === ']' && inList) {
    return buildToken({ text, kind: 'list-close', start, end: start + 1 });
  }
  return char === ',' && inList ? buildToken({ text, kind: 'comma', start, end: start + 1 }) : null;
}

interface ReadTokenInput {
  text: string;
  start: number;
  previous: QueryToken | undefined;
  inList: boolean;
}

function readToken({ text, start, previous, inList }: ReadTokenInput): QueryToken {
  const char = text.charAt(start);
  const bracket = findValueIfKnown(BRACKETS, char);
  if (bracket) {
    return buildToken({ text, kind: bracket, start, end: start + 1 });
  }
  const listPart = readListPart({ text, start, previous, inList });
  if (listPart) {
    return listPart;
  }
  if (char === '"') {
    return readString(text, start);
  }
  const operator = OPERATOR_TEXTS.find((candidate) => text.startsWith(candidate, start));
  if (hasText(operator)) {
    return buildToken({ text, kind: 'operator', start, end: start + operator.length });
  }
  if (char === '!') {
    return buildToken({ text, kind: 'unknown', start, end: start + 1 });
  }
  return readWord({ text, start, ends: inList ? LIST_WORD_END : WORD_END });
}

export function tokenize(text: string): QueryToken[] {
  const tokens: QueryToken[] = [];
  let at = 0;
  let isInList = false;
  while (at < text.length) {
    if (/\s/.test(text.charAt(at))) {
      at++;
      continue;
    }
    const token = readToken({ text, start: at, previous: tokens.at(-1), inList: isInList });
    tokens.push(token);
    if (token.kind === 'list-open') {
      isInList = true;
    } else if (token.kind === 'list-close') {
      isInList = false;
    }
    at = token.end;
  }
  return tokens;
}

export function findFieldOf(token: QueryToken | undefined): QueryField | null {
  const name = token?.kind === 'word' ? toLowerCase(token.value) : '';
  return isKeyOf(QUERY_FIELDS, name) ? name : null;
}
