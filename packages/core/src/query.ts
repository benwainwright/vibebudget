import { fuzzyIncludes } from './matching.ts';
import type { Minor } from './money.ts';
import type { IsoDate } from './month.ts';

/**
 * A small query language for finding transactions, such as
 *
 *     payee ~ londis and (amount > 10 or not category = Groceries)
 *
 * A clause is a field, an operator and a value. Clauses join with `and`
 * and `or`, `and` binding tighter, with `and` taken as read between two
 * clauses side by side. `not` turns one around, and brackets group them.
 * A word on its own looks for that text in the payee or memo. Values with
 * spaces go in double quotes.
 */

export type QueryFieldKind = 'text' | 'money' | 'date' | 'day' | 'direction';

export const QUERY_FIELDS = {
  payee: { kind: 'text', description: 'Who it was paid to or from' },
  memo: { kind: 'text', description: 'The bank’s text, or what you typed in' },
  text: { kind: 'text', description: 'The payee or the memo' },
  note: { kind: 'text', description: 'Your own note' },
  tag: { kind: 'text', description: 'Any of its tags' },
  category: { kind: 'text', description: 'Its category, or a split’s; none for no category' },
  account: { kind: 'text', description: 'The account it’s in' },
  amount: { kind: 'money', description: 'How much, in or out, in pounds' },
  direction: { kind: 'direction', description: 'in or out' },
  date: { kind: 'date', description: 'The day, as YYYY-MM-DD' },
  day: { kind: 'day', description: 'The day of the month, 1 to 31' },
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
} as const;
export type QueryOperator = keyof typeof QUERY_OPERATORS;

const TEXT_OPERATORS: QueryOperator[] = ['=', '!=', '~', '!~', '^', '~~'];
const ORDER_OPERATORS: QueryOperator[] = ['=', '!=', '<', '<=', '>', '>='];

/** The operators that make sense for a field. */
export const operatorsFor = (field: QueryField): QueryOperator[] =>
  QUERY_FIELDS[field].kind === 'text' ? TEXT_OPERATORS : QUERY_FIELDS[field].kind === 'direction' ? ['=', '!='] : ORDER_OPERATORS;

export const QUERY_KEYWORDS = ['and', 'or', 'not'] as const;

export interface QueryToken {
  kind: 'word' | 'string' | 'operator' | 'open' | 'close' | 'unknown';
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
const OPERATOR_TEXTS = Object.keys(QUERY_OPERATORS).sort((a, b) => b.length - a.length);
const WORD_END = /[\s()"=!~^<>]/;

/** Splits a query into tokens. Never fails: what it can't read is an `unknown` token. */
export function tokenize(text: string): QueryToken[] {
  const tokens: QueryToken[] = [];
  let at = 0;
  while (at < text.length) {
    const char = text[at] as string;
    if (/\s/.test(char)) {
      at++;
      continue;
    }
    const start = at;
    const push = (kind: QueryToken['kind'], end: number, value = text.slice(start, end), unterminated?: boolean) => {
      tokens.push({ kind, text: text.slice(start, end), value, start, end, ...(unterminated ? { unterminated } : {}) });
      at = end;
    };
    if (char === '(') push('open', at + 1);
    else if (char === ')') push('close', at + 1);
    else if (char === '"') {
      let end = at + 1;
      let value = '';
      while (end < text.length && text[end] !== '"') {
        if (text[end] === '\\' && end + 1 < text.length) end++;
        value += text[end];
        end++;
      }
      const closed = end < text.length;
      push('string', closed ? end + 1 : end, value, !closed);
    } else {
      const operator = OPERATOR_TEXTS.find((candidate) => text.startsWith(candidate, at));
      if (operator) push('operator', at + operator.length);
      else if (char === '!') push('unknown', at + 1);
      else {
        let end = at;
        while (end < text.length && !WORD_END.test(text[end] as string)) end++;
        push('word', end);
      }
    }
  }
  return tokens;
}

const lower = (text: string) => text.toLowerCase();
const isKeyword = (token: QueryToken | undefined, keyword: (typeof QUERY_KEYWORDS)[number]) =>
  token?.kind === 'word' && lower(token.value) === keyword;
const fieldOf = (token: QueryToken | undefined): QueryField | null =>
  token?.kind === 'word' && Object.hasOwn(QUERY_FIELDS, lower(token.value)) ? (lower(token.value) as QueryField) : null;

export type QueryNode =
  | { type: 'and' | 'or'; left: QueryNode; right: QueryNode }
  | { type: 'not'; node: QueryNode }
  /** A word or string on its own: text to find in the payee or memo. */
  | { type: 'text'; value: string }
  | { type: 'compare'; field: QueryField; operator: QueryOperator; value: string | number };

export interface QueryError {
  message: string;
  start: number;
  end: number;
}

export type ParsedQuery = { ok: true; query: QueryNode | null } | { ok: false; error: QueryError };

class ParseError extends Error {
  constructor(
    message: string,
    readonly start: number,
    readonly end: number,
  ) {
    super(message);
  }
}

/** Pounds and pence, written 12, 12.5 or £1,234.56, as minor units. */
function money(text: string): Minor | null {
  const match = /^£?(\d[\d,]*)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  return Number((match[1] as string).replaceAll(',', '')) * 100 + Number((match[2] ?? '0').padEnd(2, '0'));
}

function isDate(text: string): text is IsoDate {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

/** What a clause compares against, checked against the field's kind. */
function compareValue(field: QueryField, token: QueryToken): string | number {
  const fail = (message: string) => {
    throw new ParseError(message, token.start, token.end);
  };
  const { value } = token;
  switch (QUERY_FIELDS[field].kind) {
    case 'money':
      return money(value) ?? fail(`Expected an amount for ${field}, like 12.50`);
    case 'date':
      return isDate(value) ? value : fail(`Expected a date for ${field}, like 2026-12-31`);
    case 'day': {
      const day = /^\d{1,2}$/.test(value) ? Number(value) : 0;
      return day >= 1 && day <= 31 ? day : fail('Expected a day of the month, 1 to 31');
    }
    case 'direction':
      return ['in', 'out'].includes(lower(value)) ? lower(value) : fail('Expected in or out');
    case 'text':
      return value;
  }
}

/** Reads a query. An empty one is fine, and matches everything. */
export function parseQuery(text: string): ParsedQuery {
  const tokens = tokenize(text);
  let at = 0;
  const peek = () => tokens[at];
  const end = text.length;
  const fail = (message: string, token = peek()): never => {
    throw new ParseError(message, token?.start ?? end, token?.end ?? end);
  };
  // Whether the next token can start a term, for `and` taken as read.
  const startsTerm = (token: QueryToken | undefined) =>
    token !== undefined && (token.kind === 'open' || token.kind === 'string' || (token.kind === 'word' && !isKeyword(token, 'or')));

  const orExpression = (): QueryNode => {
    let node = andExpression();
    while (isKeyword(peek(), 'or')) {
      at++;
      node = { type: 'or', left: node, right: andExpression() };
    }
    return node;
  };
  const andExpression = (): QueryNode => {
    let node = notExpression();
    for (;;) {
      if (isKeyword(peek(), 'and')) at++;
      else if (!startsTerm(peek())) return node;
      node = { type: 'and', left: node, right: notExpression() };
    }
  };
  const notExpression = (): QueryNode => {
    if (!isKeyword(peek(), 'not')) return primary();
    at++;
    return { type: 'not', node: notExpression() };
  };
  const primary = (): QueryNode => {
    const token = peek();
    if (token === undefined) return fail('Expected something to search for');
    if (token.kind === 'open') {
      at++;
      const node = orExpression();
      if (peek()?.kind !== 'close') fail('Expected )');
      at++;
      return node;
    }
    if (token.kind === 'string') {
      if (token.unterminated) fail('Expected a closing "', token);
      at++;
      return { type: 'text', value: token.value };
    }
    if (token.kind === 'word' && !isKeyword(token, 'and') && !isKeyword(token, 'or')) {
      at++;
      const field = fieldOf(token);
      const operator = peek();
      if (field === null || operator?.kind !== 'operator') return { type: 'text', value: token.value };
      at++;
      const symbol = operator.text as QueryOperator;
      if (!operatorsFor(field).includes(symbol)) fail(`${field} can’t use ${symbol}`, operator);
      const value = peek();
      if (value?.kind !== 'word' && value?.kind !== 'string') return fail(`Expected a value for ${field} after ${symbol}`, value);
      if (value.unterminated) fail('Expected a closing "', value);
      at++;
      return { type: 'compare', field, operator: symbol, value: compareValue(field, value) };
    }
    if (token.kind === 'operator') return fail(`Expected a field before ${token.text}`);
    return fail(`Didn’t expect ${token.text}`);
  };

  try {
    if (tokens.length === 0) return { ok: true, query: null };
    const query = orExpression();
    if (at < tokens.length) fail(peek()?.kind === 'close' ? 'Didn’t expect ) without its (' : `Didn’t expect ${peek()?.text}`);
    return { ok: true, query };
  } catch (error) {
    const { message, start, end: stop } = error as ParseError;
    return { ok: false, error: { message, start, end: stop } };
  }
}

/** What a query looks at in a transaction. */
export interface Searchable {
  accountId: string;
  date: IsoDate;
  amount: Minor;
  payee: string;
  memo: string;
  note?: string;
  tags?: readonly string[];
  /** Left out for a transaction that has none yet, such as one just in from the bank. */
  categoryId?: string | null;
  splits?: readonly { categoryId: string }[];
}

/** Names for the ids a transaction has. */
export interface QueryNames {
  accounts: ReadonlyMap<string, string>;
  categories: ReadonlyMap<string, string>;
}

/** For when names aren't to hand: accounts and categories are then known only by id. */
export const NO_NAMES: QueryNames = { accounts: new Map(), categories: new Map() };

const tidy = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim();

function matchesText(texts: readonly string[], operator: QueryOperator, value: string): boolean {
  const target = tidy(value);
  const test = (text: string) => {
    switch (operator) {
      case '=':
      case '!=':
        return tidy(text) === target;
      case '~':
      case '!~':
        return tidy(text).includes(target);
      case '^':
        return tidy(text).startsWith(target);
      default:
        return fuzzyIncludes(text, value);
    }
  };
  // Negative ones hold when no text matches.
  return (operator === '!=' || operator === '!~') !== texts.some(test);
}

function compareOrdered<T extends string | number>(actual: T, operator: QueryOperator, value: T): boolean {
  switch (operator) {
    case '<':
      return actual < value;
    case '<=':
      return actual <= value;
    case '>':
      return actual > value;
    case '>=':
      return actual >= value;
    case '!=':
      return actual !== value;
    default:
      return actual === value;
  }
}

function matchesCompare(node: Extract<QueryNode, { type: 'compare' }>, item: Searchable, names: QueryNames): boolean {
  const { field, operator, value } = node;
  switch (field) {
    case 'payee':
    case 'memo':
    case 'note':
      return matchesText([item[field] ?? ''], operator, value as string);
    case 'text':
      return matchesText([item.payee, item.memo], operator, value as string);
    case 'tag':
      return matchesText(item.tags ?? [], operator, value as string);
    case 'account':
      // By name, or by id, as a rule for a deleted account has it.
      return matchesText([names.accounts.get(item.accountId) ?? item.accountId], operator, value as string);
    case 'category': {
      if (lower(value as string) === 'none' && (operator === '=' || operator === '!=')) {
        return (item.categoryId == null) === (operator === '=');
      }
      const ids = [item.categoryId ?? null, ...(item.splits ?? []).map((split) => split.categoryId)];
      const categoryNames = ids.flatMap((id) => (id === null ? [] : [names.categories.get(id) ?? '']));
      return matchesText(categoryNames, operator, value as string);
    }
    case 'amount':
      return compareOrdered(Math.abs(item.amount), operator, value as number);
    case 'direction':
      return compareOrdered(item.amount < 0 ? 'out' : item.amount > 0 ? 'in' : '', operator, value as string);
    case 'date':
      return compareOrdered(item.date, operator, value as string);
    case 'day':
      return compareOrdered(Number(item.date.slice(8, 10)), operator, value as number);
  }
}

/** Whether a transaction matches a query. No query matches everything. */
export function matchesQuery(query: QueryNode | null, item: Searchable, names: QueryNames): boolean {
  if (query === null) return true;
  switch (query.type) {
    case 'and':
      return matchesQuery(query.left, item, names) && matchesQuery(query.right, item, names);
    case 'or':
      return matchesQuery(query.left, item, names) || matchesQuery(query.right, item, names);
    case 'not':
      return !matchesQuery(query.node, item, names);
    case 'text':
      return matchesText([item.payee, item.memo], '~', query.value);
    case 'compare':
      return matchesCompare(query, item, names);
  }
}

const parsedQueries = new Map<string, QueryNode | null>();

/**
 * Whether a transaction matches a query written out, as rules and schedules
 * keep them. Each is read once. One that's empty or doesn't read matches nothing.
 */
export function matchesQueryText(text: string, item: Searchable, names: QueryNames = NO_NAMES): boolean {
  if (!parsedQueries.has(text)) {
    const parsed = parseQuery(text);
    parsedQueries.set(text, parsed.ok ? parsed.query : null);
  }
  const query = parsedQueries.get(text) as QueryNode | null;
  return query !== null && matchesQuery(query, item, names);
}

/** How each token reads, for colouring a query as you type it. */
export type QueryRole = 'keyword' | 'field' | 'operator' | 'value' | 'text' | 'bracket' | 'error';

export function highlightQuery(text: string): { start: number; end: number; role: QueryRole }[] {
  const tokens = tokenize(text);
  const parsed = parseQuery(text);
  return tokens.map((token, index) => {
    const previous = tokens[index - 1];
    const next = tokens[index + 1];
    let role: QueryRole;
    if (token.kind === 'open' || token.kind === 'close') role = 'bracket';
    else if (token.kind === 'operator') role = 'operator';
    else if (token.kind === 'unknown' || token.unterminated) role = 'error';
    else if (previous?.kind === 'operator') role = 'value';
    else if (token.kind === 'word' && QUERY_KEYWORDS.some((keyword) => isKeyword(token, keyword))) role = 'keyword';
    else if (fieldOf(token) && next?.kind === 'operator') role = 'field';
    else role = 'text';
    // The token the error points at, unless it's past the end.
    if (!parsed.ok && parsed.error.start === token.start && parsed.error.start < text.length) role = 'error';
    return { start: token.start, end: token.end, role };
  });
}

/** What can go where the cursor is, for suggestions. */
export interface QueryCompletion {
  /** A field, NOT or a bracket; an operator; a value; or a keyword to carry on. */
  expect: 'term' | 'operator' | 'value' | 'next';
  /** The field an operator or value is for. */
  field?: QueryField;
  /** What's typed so far of the word at the cursor, without quotes. */
  prefix: string;
  /** The part of the text a suggestion replaces. */
  from: number;
  to: number;
  /** Brackets open at the cursor. */
  open: number;
}

export function completeQuery(text: string, cursor: number): QueryCompletion {
  const tokens = tokenize(text);
  // The word or string being typed, if the cursor is in or just after one.
  const current = tokens.find((token) => (token.kind === 'word' || token.kind === 'string') && token.start < cursor && cursor <= token.end);
  const before = tokens.filter((token) => token.end <= (current?.start ?? cursor));
  let expect: QueryCompletion['expect'] = 'term';
  let field: QueryField | undefined;
  let open = 0;
  for (const token of before) {
    if (token.kind === 'open') {
      open++;
      expect = 'term';
    } else if (token.kind === 'close') {
      open = Math.max(0, open - 1);
      expect = 'next';
    } else if (token.kind === 'operator') {
      expect = 'value';
    } else if (token.kind === 'unknown') {
      expect = 'next';
    } else if (expect === 'value' || token.kind === 'string') {
      expect = 'next';
      field = undefined;
    } else if (QUERY_KEYWORDS.some((keyword) => isKeyword(token, keyword))) {
      expect = 'term';
    } else if (fieldOf(token)) {
      expect = 'operator';
      field = fieldOf(token) as QueryField;
    } else {
      expect = 'next';
    }
  }
  if (current === undefined) {
    return { expect, field: expect === 'operator' || expect === 'value' ? field : undefined, prefix: '', from: cursor, to: cursor, open };
  }
  const prefix =
    current.kind === 'string' ? current.value.slice(0, cursor - current.start - 1) : current.text.slice(0, cursor - current.start);
  // A word where an operator goes means the field was just text, so this is the next term.
  if (expect === 'operator') expect = 'next';
  return { expect, field: expect === 'value' ? field : undefined, prefix, from: current.start, to: current.end, open };
}

/** A value as it's written in a query: in quotes if it needs them. */
export const quoteValue = (value: string) =>
  value !== '' && !WORD_END.test(value) && !QUERY_KEYWORDS.includes(lower(value) as never)
    ? value
    : `"${value.replaceAll(/["\\]/g, '\\$&')}"`;
