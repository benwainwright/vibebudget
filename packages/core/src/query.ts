import { fuzzyIncludes } from './matching.ts';
import type { Minor } from './money.ts';
import type { IsoDate } from './month.ts';
import { TRANSACTION_SORTS, type SortOrder, type TransactionSort } from './types.ts';

/**
 * A small query language for finding transactions, such as
 *
 *     payee ~ londis and (amount > 10 or not category in [Groceries, "Eating out"]) order by date desc
 *
 * A clause is a field, an operator and a value, or a field, `in` and a list
 * of values in square brackets. Clauses join with `and` and `or`, `and`
 * binding tighter, with `and` taken as read between two clauses side by
 * side. `not` turns one around, and brackets group them. A word on its own
 * looks for that text in the payee or memo. Values with spaces go in double
 * quotes. `order by` a field, `asc` or `desc`, can end it.
 *
 * Rules use a statement around a query: `set category = Groceries and
 * payee = Tesco where payee ~ "tesco stores"`.
 */

export type QueryFieldKind = 'text' | 'money' | 'date' | 'month' | 'day' | 'direction' | 'flag';

export const QUERY_FIELDS = {
  payee: { kind: 'text', description: 'Who it was paid to or from, or a split part’s payee' },
  memo: { kind: 'text', description: 'The bank’s text, or what you typed in' },
  text: { kind: 'text', description: 'The payee or the memo' },
  note: { kind: 'text', description: 'Your own note' },
  tag: { kind: 'text', description: 'Any of its tags' },
  category: { kind: 'text', description: 'Its category, or a split’s; none for no category' },
  account: { kind: 'text', description: 'The account it’s in' },
  schedule: { kind: 'text', description: 'The scheduled transaction it’s linked to; none for none' },
  amount: { kind: 'money', description: 'How much, in or out, in pounds' },
  direction: { kind: 'direction', description: 'in or out' },
  date: { kind: 'date', description: 'The day, as YYYY-MM-DD' },
  month: { kind: 'month', description: 'The month, as YYYY-MM' },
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
  transfer: 'The account to make it a transfer to or from',
} as const;
export type RuleSetField = keyof typeof RULE_SET_FIELDS;

export const QUERY_KEYWORDS = ['and', 'or', 'not', 'in', 'order', 'by', 'asc', 'desc', 'set', 'where'] as const;
type Keyword = (typeof QUERY_KEYWORDS)[number];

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
const LIST_WORD_END = /[\s()"=!~^<>,\]]/;

const lower = (text: string) => text.toLowerCase();
const isKeyword = (token: QueryToken | undefined, keyword: Keyword) => token?.kind === 'word' && lower(token.value) === keyword;

/** Splits a query into tokens. Never fails: what it can't read is an `unknown` token. */
export function tokenize(text: string): QueryToken[] {
  const tokens: QueryToken[] = [];
  let at = 0;
  // Square brackets, and commas, only mean a list after `in`.
  let inList = false;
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
    else if (char === '[' && !inList && isKeyword(tokens.at(-1), 'in')) {
      inList = true;
      push('list-open', at + 1);
    } else if (inList && char === ']') {
      inList = false;
      push('list-close', at + 1);
    } else if (inList && char === ',') push('comma', at + 1);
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
        const ends = inList ? LIST_WORD_END : WORD_END;
        let end = at;
        while (end < text.length && !ends.test(text[end] as string)) end++;
        push('word', end);
      }
    }
  }
  return tokens;
}

const fieldOf = (token: QueryToken | undefined): QueryField | null =>
  token?.kind === 'word' && Object.hasOwn(QUERY_FIELDS, lower(token.value)) ? (lower(token.value) as QueryField) : null;

export type QueryValue = string | number | boolean;

export type QueryNode =
  | { type: 'and' | 'or'; left: QueryNode; right: QueryNode }
  | { type: 'not'; node: QueryNode }
  /** A word or string on its own: text to find in the payee or memo. */
  | { type: 'text'; value: string }
  | { type: 'compare'; field: QueryField; operator: Exclude<QueryOperator, 'in'>; value: QueryValue }
  | { type: 'in'; field: QueryField; values: QueryValue[] };

export interface QueryError {
  message: string;
  start: number;
  end: number;
}

export type ParsedQuery = { ok: true; query: QueryNode | null; order?: QueryOrder } | { ok: false; error: QueryError };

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
function compareValue(field: QueryField, token: QueryToken): QueryValue {
  const fail = (message: string): never => {
    throw new ParseError(message, token.start, token.end);
  };
  const { value } = token;
  switch (QUERY_FIELDS[field].kind) {
    case 'money':
      return money(value) ?? fail(`Expected an amount for ${field}, like 12.50`);
    case 'date':
      return isDate(value) ? value : fail(`Expected a date for ${field}, like 2026-12-31`);
    case 'month':
      return /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : fail(`Expected a month for ${field}, like 2026-12`);
    case 'day': {
      const day = /^\d{1,2}$/.test(value) ? Number(value) : 0;
      return day >= 1 && day <= 31 ? day : fail('Expected a day of the month, 1 to 31');
    }
    case 'direction':
      return ['in', 'out'].includes(lower(value)) ? lower(value) : fail('Expected in or out');
    case 'flag':
      return (
        ['yes', 'true'].includes(lower(value)) || (['no', 'false'].includes(lower(value)) ? false : fail(`Expected yes or no for ${field}`))
      );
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
  const orderNext = () => isKeyword(tokens[at], 'order') && isKeyword(tokens[at + 1], 'by');
  // Whether the next token can start a term, for `and` taken as read.
  const startsTerm = (token: QueryToken | undefined) =>
    token !== undefined &&
    !orderNext() &&
    (token.kind === 'open' || token.kind === 'string' || (token.kind === 'word' && !isKeyword(token, 'or')));
  const valueToken = (field: QueryField, after: string) => {
    const value = peek();
    if (value?.kind !== 'word' && value?.kind !== 'string') return fail(`Expected a value for ${field} after ${after}`, value);
    if (value.unterminated) fail('Expected a closing "', value);
    at++;
    return compareValue(field, value);
  };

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
  const list = (field: QueryField): QueryNode => {
    if (peek()?.kind !== 'list-open') fail('Expected [ to start the list');
    at++;
    const values: QueryValue[] = [];
    for (;;) {
      values.push(valueToken(field, values.length === 0 ? '[' : ','));
      const next = peek();
      at++;
      if (next?.kind === 'list-close') return { type: 'in', field, values };
      if (next?.kind !== 'comma') fail('Expected , or ] in the list', next);
    }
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
      if (field !== null && isKeyword(operator, 'in')) {
        if (!operatorsFor(field).includes('in')) fail(`${field} can’t use in`, operator);
        at++;
        return list(field);
      }
      if (field === null || operator?.kind !== 'operator') return { type: 'text', value: token.value };
      at++;
      const symbol = operator.text as Exclude<QueryOperator, 'in'>;
      if (!operatorsFor(field).includes(symbol)) fail(`${field} can’t use ${symbol}`, operator);
      return { type: 'compare', field, operator: symbol, value: valueToken(field, symbol) };
    }
    if (token.kind === 'operator') return fail(`Expected a field before ${token.text}`);
    return fail(`Didn’t expect ${token.text}`);
  };
  const order = (): QueryOrder => {
    at += 2;
    const field = peek();
    if (!ORDER_FIELDS.includes(lower(field?.value ?? '') as TransactionSort) || field?.kind !== 'word') {
      fail(`Expected ${ORDER_FIELDS.join(', ')} to order by`, field);
    }
    at++;
    const direction = peek();
    if (isKeyword(direction, 'asc') || isKeyword(direction, 'desc')) at++;
    return {
      field: lower((field as QueryToken).value) as TransactionSort,
      direction: isKeyword(direction, 'desc') ? 'desc' : 'asc',
    };
  };

  try {
    const query = tokens.length === 0 || orderNext() ? null : orExpression();
    const ordered = orderNext() ? order() : undefined;
    if (at < tokens.length) fail(peek()?.kind === 'close' ? 'Didn’t expect ) without its (' : `Didn’t expect ${peek()?.text}`);
    return { ok: true, query, ...(ordered ? { order: ordered } : {}) };
  } catch (error) {
    const { message, start, end: stop } = error as ParseError;
    return { ok: false, error: { message, start, end: stop } };
  }
}

/** A query with its `order by` put in place of any it had: what pressing a column's heading does. */
export function withOrder(text: string, order: QueryOrder | null): string {
  const tokens = tokenize(text);
  const index = tokens.findIndex((token, at) => isKeyword(token, 'order') && isKeyword(tokens[at + 1], 'by'));
  const query = (index === -1 ? text : text.slice(0, (tokens[index] as QueryToken).start)).trim();
  if (order === null) return query;
  return `${query} order by ${order.field} ${order.direction}`.trim();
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
  splits?: readonly { categoryId: string; payee?: string }[];
  recurringId?: string | null;
  /** A payment the bank hasn't settled yet. */
  pending?: boolean;
}

/** Names for the ids a transaction has. */
export interface QueryNames {
  accounts: ReadonlyMap<string, string>;
  categories: ReadonlyMap<string, string>;
  schedules?: ReadonlyMap<string, string>;
}

/** For when names aren't to hand: accounts and categories are then known only by id. */
export const NO_NAMES: QueryNames = { accounts: new Map(), categories: new Map(), schedules: new Map() };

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

function compareOrdered<T extends QueryValue>(actual: T, operator: QueryOperator, value: T): boolean {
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

/** The payee, and any split part's own payee. */
const payees = (item: Searchable) => [item.payee, ...(item.splits ?? []).flatMap((split) => (split.payee ? [split.payee] : []))];

function matchesCompare(field: QueryField, operator: QueryOperator, value: QueryValue, item: Searchable, names: QueryNames): boolean {
  switch (field) {
    case 'payee':
      return matchesText(payees(item), operator, value as string);
    case 'memo':
    case 'note':
      return matchesText([item[field] ?? ''], operator, value as string);
    case 'text':
      return matchesText([...payees(item), item.memo], operator, value as string);
    case 'tag':
      return matchesText(item.tags ?? [], operator, value as string);
    case 'account':
      // By name, or by id, as a rule for a deleted account has it.
      return matchesText([names.accounts.get(item.accountId) ?? item.accountId], operator, value as string);
    case 'schedule': {
      const id = item.recurringId ?? null;
      if (lower(value as string) === 'none' && (operator === '=' || operator === '!=')) return (id === null) === (operator === '=');
      return matchesText(id === null ? [] : [names.schedules?.get(id) ?? id], operator, value as string);
    }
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
    case 'month':
      return compareOrdered(item.date.slice(0, 7), operator, value as string);
    case 'day':
      return compareOrdered(Number(item.date.slice(8, 10)), operator, value as number);
    case 'settled':
      return compareOrdered(!item.pending, operator, value as boolean);
    case 'split':
      return compareOrdered((item.splits ?? []).length > 0, operator, value as boolean);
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
      return matchesText([...payees(item), item.memo], '~', query.value);
    case 'compare':
      return matchesCompare(query.field, query.operator, query.value, item, names);
    case 'in':
      return query.values.some((value) => matchesCompare(query.field, '=', value, item, names));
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

/** What can come next, as a query is read from the start. */
type QueryState = 'term' | 'next' | 'operator' | 'value' | 'list' | 'list-value' | 'list-next' | 'by' | 'order-field' | 'direction' | 'end';

interface Walk {
  roles: QueryRole[];
  state: QueryState;
  field?: QueryField;
  open: number;
}

/**
 * Reads tokens from the start, saying what each is and what can come after
 * the last: the colouring and the suggestions both go by it. A field is a
 * field when an operator, `in` or nothing yet follows it.
 */
function walk(tokens: readonly QueryToken[]): Walk {
  const roles: QueryRole[] = [];
  let state: QueryState = 'term';
  let field: QueryField | undefined;
  let open = 0;
  // A token where a term or what follows one goes.
  const term = (token: QueryToken, next: QueryToken | undefined): QueryRole => {
    if (token.kind === 'open') {
      open++;
      state = 'term';
      return 'bracket';
    }
    if (token.kind === 'close') {
      open = Math.max(0, open - 1);
      state = 'next';
      return 'bracket';
    }
    if (token.kind === 'operator') {
      state = 'value';
      field = undefined;
      return 'operator';
    }
    if (token.kind === 'word' && isKeyword(token, 'order') && (next === undefined || isKeyword(next, 'by'))) {
      state = 'by';
      return 'keyword';
    }
    if (isKeyword(token, 'and') || isKeyword(token, 'or') || isKeyword(token, 'not')) {
      state = 'term';
      return 'keyword';
    }
    if (fieldOf(token) && (next === undefined || next.kind === 'operator' || isKeyword(next, 'in'))) {
      state = 'operator';
      field = fieldOf(token) as QueryField;
      return 'field';
    }
    state = 'next';
    return token.kind === 'unknown' || token.unterminated ? 'error' : token.kind === 'word' || token.kind === 'string' ? 'text' : 'bracket';
  };
  tokens.forEach((token, index) => {
    const next = tokens[index + 1];
    let role: QueryRole;
    const isValue = token.kind === 'word' || token.kind === 'string';
    if (state === 'operator' && (token.kind === 'operator' || isKeyword(token, 'in'))) {
      role = 'operator';
      state = token.kind === 'operator' ? 'value' : 'list';
    } else if (state === 'value' && isValue) {
      role = token.unterminated ? 'error' : 'value';
      state = 'next';
    } else if (state === 'list' && token.kind === 'list-open') {
      role = 'bracket';
      state = 'list-value';
    } else if (state === 'list-value' && isValue) {
      role = token.unterminated ? 'error' : 'value';
      state = 'list-next';
    } else if ((state === 'list-value' || state === 'list-next') && (token.kind === 'comma' || token.kind === 'list-close')) {
      role = 'bracket';
      state = token.kind === 'comma' ? 'list-value' : 'next';
    } else if (state === 'by') {
      // Only ever `by`: `order` is a keyword only before it.
      role = 'keyword';
      state = 'order-field';
    } else if (state === 'order-field') {
      role = ORDER_FIELDS.includes(lower(token.value) as TransactionSort) ? 'field' : 'error';
      state = 'direction';
    } else if (state === 'direction' || state === 'end') {
      role = state === 'direction' && (isKeyword(token, 'asc') || isKeyword(token, 'desc')) ? 'keyword' : 'error';
      state = 'end';
    } else role = term(token, next);
    roles.push(role);
  });
  return { roles, state, field, open };
}

export function highlightQuery(text: string, offset = 0): { start: number; end: number; role: QueryRole }[] {
  const tokens = tokenize(text);
  const parsed = parseQuery(text);
  const { roles } = walk(tokens);
  return tokens.map((token, index) => ({
    start: token.start + offset,
    end: token.end + offset,
    // The token the error points at, unless it's past the end.
    role: !parsed.ok && parsed.error.start === token.start && parsed.error.start < text.length ? 'error' : (roles[index] as QueryRole),
  }));
}

/** What can go where the cursor is, for suggestions. */
export interface QueryCompletion {
  /**
   * In a query: a field, NOT or a bracket (term); an operator; a value; `[`
   * after `in` (list); a comma or `]` in a list (list-next); a keyword to
   * carry on (next); `by`, a field to order by, or `asc` or `desc`. In a
   * rule: `set`, a field to set (assign), `=`, its value (assigned), or
   * `and` or `where` (assign-next). Nothing (end) after it all.
   */
  expect:
    | 'term'
    | 'operator'
    | 'value'
    | 'list'
    | 'list-next'
    | 'next'
    | 'by'
    | 'order-field'
    | 'direction'
    | 'end'
    | 'set'
    | 'assign'
    | 'equals'
    | 'assigned'
    | 'assign-next';
  /** The field an operator or value is for. */
  field?: QueryField | RuleSetField;
  /** A value goes in a list. */
  inList?: boolean;
  /** What's typed so far of the word at the cursor, without quotes. */
  prefix: string;
  /** The part of the text a suggestion replaces. */
  from: number;
  to: number;
  /** Brackets open at the cursor. */
  open: number;
}

/** The word or string being typed, if the cursor is in or just after one, and the tokens before it. */
function atCursor(tokens: readonly QueryToken[], cursor: number) {
  const current = tokens.find((token) => (token.kind === 'word' || token.kind === 'string') && token.start < cursor && cursor <= token.end);
  const before = tokens.filter((token) => token.end <= (current?.start ?? cursor));
  const prefix =
    current === undefined
      ? ''
      : current.kind === 'string'
        ? current.value.slice(0, cursor - current.start - 1)
        : current.text.slice(0, cursor - current.start);
  return { current, before, prefix, from: current?.start ?? cursor, to: current?.end ?? cursor };
}

export function completeQuery(text: string, cursor: number): QueryCompletion {
  const { current, before, prefix, from, to } = atCursor(tokenize(text), cursor);
  const { state, field, open } = walk(before);
  const EXPECT: Record<QueryState, QueryCompletion['expect']> = {
    term: 'term',
    next: 'next',
    operator: 'operator',
    value: 'value',
    list: 'list',
    'list-value': 'value',
    'list-next': 'list-next',
    by: 'by',
    'order-field': 'order-field',
    direction: 'direction',
    end: 'end',
  };
  let expect = EXPECT[state];
  // A word where an operator goes means the field was just text, so this is the next term.
  if (current !== undefined && expect === 'operator') expect = 'next';
  return {
    expect,
    field: expect === 'operator' || expect === 'value' ? field : undefined,
    ...(state === 'list-value' ? { inList: true } : {}),
    prefix,
    from,
    to,
    open,
  };
}

/** A value as it's written in a query: in quotes if it needs them. */
export const quoteValue = (value: string) =>
  value !== '' && !LIST_WORD_END.test(value) && !value.includes('[') && !QUERY_KEYWORDS.includes(lower(value) as never)
    ? value
    : `"${value.replaceAll(/["\\]/g, '\\$&')}"`;

/** A rule as written: what it sets, and the query for what it applies to. */
export interface RuleStatement {
  set: Partial<Record<RuleSetField, string>>;
  /** The query after `where`, as written. */
  where: string;
}

export type ParsedStatement = { ok: true; statement: RuleStatement } | { ok: false; error: QueryError };

/** Reads a rule: `set category = Groceries and payee = Tesco where payee ~ tesco`. */
export function parseRuleStatement(text: string): ParsedStatement {
  const tokens = tokenize(text);
  let at = 0;
  const peek = () => tokens[at];
  const fail = (message: string, token = peek()): never => {
    throw new ParseError(message, token?.start ?? text.length, token?.end ?? text.length);
  };
  try {
    if (!isKeyword(peek(), 'set')) fail('Start with what the rule does, like set category = Groceries where payee ~ tesco');
    at++;
    const set: RuleStatement['set'] = {};
    for (;;) {
      const field = peek();
      const name = lower(field?.value ?? '') as RuleSetField;
      if (field?.kind !== 'word' || !Object.hasOwn(RULE_SET_FIELDS, name)) fail('Expected category, payee or transfer to set', field);
      if (set[name] !== undefined) fail(`${name} is set twice`, field);
      at++;
      if (peek()?.text !== '=') fail(`Expected = after ${name}`);
      at++;
      const value = peek();
      if ((value?.kind !== 'word' && value?.kind !== 'string') || value.unterminated) fail(`Expected a value for ${name}`, value);
      at++;
      set[name] = (value as QueryToken).value;
      if (isKeyword(peek(), 'and')) at++;
      else if (isKeyword(peek(), 'where')) break;
      else fail('Expected and, or where and the transactions it applies to');
    }
    const where = peek() as QueryToken;
    if (set.category !== undefined && set.transfer !== undefined) fail('Set a category or a transfer, not both', tokens[1]);
    const offset = where.end;
    const query = text.slice(offset);
    const parsed = parseQuery(query);
    if (!parsed.ok) throw new ParseError(parsed.error.message, parsed.error.start + offset, parsed.error.end + offset);
    if (parsed.query === null) fail('Expected the transactions it applies to after where', undefined);
    if (parsed.order)
      fail(
        'A rule can’t order what it matches',
        tokens.find((token) => isKeyword(token, 'order') && token.start > offset),
      );
    return { ok: true, statement: { set, where: query.trim() } };
  } catch (error) {
    const { message, start, end } = error as ParseError;
    return { ok: false, error: { message, start, end } };
  }
}

/** A rule written out from what it sets and where. */
export function formatRuleStatement({ set, where }: RuleStatement): string {
  const parts = (Object.keys(RULE_SET_FIELDS) as RuleSetField[]).flatMap((field) =>
    set[field] === undefined ? [] : [`${field} = ${quoteValue(set[field] as string)}`],
  );
  return `set ${parts.join(' and ')} where ${where}`;
}

/** Where `where` is in a rule, once what it sets has been read, or -1. */
function whereIndex(tokens: readonly QueryToken[]): number {
  return tokens.findIndex((token, index) => isKeyword(token, 'where') && index > 0 && tokens[index - 1]?.kind !== 'operator');
}

/** Colours a rule: what it sets, then its query. */
export function highlightStatement(text: string): { start: number; end: number; role: QueryRole }[] {
  const tokens = tokenize(text);
  const where = whereIndex(tokens);
  const head = where === -1 ? tokens : tokens.slice(0, where + 1);
  const parsed = parseRuleStatement(text);
  const parts = head.map((token, index) => {
    const previous = head[index - 1];
    let role: QueryRole;
    if (isKeyword(token, 'set') || isKeyword(token, 'and') || isKeyword(token, 'where')) role = 'keyword';
    else if (token.kind === 'operator') role = token.text === '=' ? 'operator' : 'error';
    else if (previous?.kind === 'operator') role = token.unterminated ? 'error' : 'value';
    else if (Object.hasOwn(RULE_SET_FIELDS, lower(token.value))) role = 'field';
    else role = 'error';
    // The token the error points at, unless it's past the end.
    if (!parsed.ok && parsed.error.start === token.start && parsed.error.start < text.length) role = 'error';
    return { start: token.start, end: token.end, role };
  });
  if (where === -1) return parts;
  const offset = (tokens[where] as QueryToken).end;
  return [...parts, ...highlightQuery(text.slice(offset), offset)];
}

/** What can go at the cursor in a rule: what it sets, then the query. */
export function completeStatement(text: string, cursor: number): QueryCompletion {
  const tokens = tokenize(text);
  const where = whereIndex(tokens);
  const offset = where === -1 ? Infinity : (tokens[where] as QueryToken).end;
  if (cursor > offset) {
    const completion = completeQuery(text.slice(offset), cursor - offset);
    return { ...completion, from: completion.from + offset, to: completion.to + offset };
  }
  const { before, prefix, from, to } = atCursor(tokens, cursor);
  let expect: QueryCompletion['expect'] = 'set';
  let field: RuleSetField | undefined;
  for (const token of before) {
    if (expect === 'set') expect = 'assign';
    else if (expect === 'assign') {
      field = lower(token.value) as RuleSetField;
      expect = 'equals';
    } else if (expect === 'equals') expect = 'assigned';
    else if (expect === 'assigned') expect = 'assign-next';
    else expect = 'assign';
  }
  return { expect, ...(expect === 'assigned' ? { field } : {}), prefix, from, to, open: 0 };
}
