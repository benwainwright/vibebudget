import { fuzzyIncludes } from '../fuzzy.ts';
import type { Minor } from '../money.ts';
import { dayOfMonth, monthOf, type IsoDate } from '../month.ts';
import { lower, type QueryField, type QueryOperator } from './language.ts';
import { parseQuery, type QueryNode, type QueryValue } from './parse.ts';
import { currentDay, dateRange, isRelative } from './relative.ts';

/** What a query looks at in a transaction. */
export interface Searchable {
  accountId: string;
  date: IsoDate;
  amount: Minor;
  payee: string;
  /** The name a transfer came with, which finds it as well as its payee does. */
  originalPayee?: string;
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
  /** Each tagged payee's tags, by its name. */
  payeeTags?: ReadonlyMap<string, readonly string[]>;
  /** The day relative dates count from, if not today. */
  today?: IsoDate;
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

/** How a date compares with the days a date in a query covers: one day, or a few for a relative one. */
function inRange(date: IsoDate, operator: QueryOperator, range: { from: IsoDate; to: IsoDate }): boolean {
  switch (operator) {
    case '<':
      return date < range.from;
    case '<=':
      return date <= range.to;
    case '>':
      return date > range.to;
    case '>=':
      return date >= range.from;
    case '!=':
      return date < range.from || date > range.to;
    default:
      return date >= range.from && date <= range.to;
  }
}

/** The payee, the name a transfer came with, and any split part's own payee. */
const payees = (item: Searchable) => [
  item.payee,
  ...(item.originalPayee === undefined ? [] : [item.originalPayee]),
  ...(item.splits ?? []).flatMap((split) => (split.payee ? [split.payee] : [])),
];

const isNoneTest = (operator: QueryOperator, value: QueryValue): boolean =>
  lower(String(value)) === 'none' && (operator === '=' || operator === '!=');

function matchesSchedule(id: string | null, operator: QueryOperator, value: string, names: QueryNames): boolean {
  if (isNoneTest(operator, value)) return (id === null) === (operator === '=');
  return matchesText(id === null ? [] : [names.schedules?.get(id) ?? id], operator, value);
}

function matchesCategory({ categoryId, splits = [] }: Searchable, operator: QueryOperator, value: string, names: QueryNames): boolean {
  if (isNoneTest(operator, value)) return (categoryId == null) === (operator === '=');
  const ids = [categoryId ?? null, ...splits.map((split) => split.categoryId)];
  return matchesText(
    ids.flatMap((id) => (id === null ? [] : [names.categories.get(id) ?? ''])),
    operator,
    value,
  );
}

const directionOf = (amount: Minor): string => (amount < 0 ? 'out' : amount > 0 ? 'in' : '');

const matchesDate = (date: IsoDate, operator: QueryOperator, value: string, names: QueryNames): boolean =>
  inRange(date, operator, dateRange(value, names.today ?? currentDay()));

const matchesMonth = (date: IsoDate, operator: QueryOperator, value: string, names: QueryNames): boolean =>
  isRelative(value) ? matchesDate(date, operator, value, names) : compareOrdered(monthOf(date), operator, value);

type Compare = (item: Searchable, operator: QueryOperator, value: QueryValue, names: QueryNames) => boolean;

/** Compares one of a transaction's texts, or several. The value for a text field is always a string. */
const comparingText =
  (textsOf: (item: Searchable, names: QueryNames) => readonly string[]): Compare =>
  (item, operator, value, names) =>
    matchesText(textsOf(item, names), operator, value as string);

/** How each field is compared. The parser has checked that the value is of the field's kind. */
const COMPARES: Record<QueryField, Compare> = {
  payee: comparingText(payees),
  memo: comparingText((item) => [item.memo]),
  note: comparingText((item) => [item.note ?? '']),
  text: comparingText((item) => [...payees(item), item.memo]),
  tag: comparingText((item) => item.tags ?? []),
  'payee.tag': comparingText((item, names) => payees(item).flatMap((payee) => names.payeeTags?.get(payee) ?? [])),
  // By name, or by id, as a rule for a deleted account has it.
  account: comparingText((item, names) => [names.accounts.get(item.accountId) ?? item.accountId]),
  schedule: (item, operator, value, names) => matchesSchedule(item.recurringId ?? null, operator, value as string, names),
  category: (item, operator, value, names) => matchesCategory(item, operator, value as string, names),
  amount: (item, operator, value) => compareOrdered(Math.abs(item.amount), operator, value as number),
  direction: (item, operator, value) => compareOrdered(directionOf(item.amount), operator, value as string),
  date: (item, operator, value, names) => matchesDate(item.date, operator, value as string, names),
  month: (item, operator, value, names) => matchesMonth(item.date, operator, value as string, names),
  day: (item, operator, value) => compareOrdered(dayOfMonth(item.date), operator, value as number),
  settled: (item, operator, value) => compareOrdered(!item.pending, operator, value as boolean),
  split: (item, operator, value) => compareOrdered((item.splits ?? []).length > 0, operator, value as boolean),
};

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
      return COMPARES[query.field](item, query.operator, query.value, names);
    case 'in':
      return query.values.some((value) => COMPARES[query.field](item, '=', value, names));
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
