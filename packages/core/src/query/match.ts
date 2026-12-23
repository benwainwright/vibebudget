import { fuzzyIncludes } from '../fuzzy.ts';
import type { Minor } from '../money.ts';
import type { IsoDate } from '../month.ts';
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
    case 'payee.tag':
      return matchesText(
        payees(item).flatMap((payee) => names.payeeTags?.get(payee) ?? []),
        operator,
        value as string,
      );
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
      return inRange(item.date, operator, dateRange(value as string, names.today ?? currentDay()));
    case 'month':
      return isRelative(value as string)
        ? inRange(item.date, operator, dateRange(value as string, names.today ?? currentDay()))
        : compareOrdered(item.date.slice(0, 7), operator, value as string);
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
