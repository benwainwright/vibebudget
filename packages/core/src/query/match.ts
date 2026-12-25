import { hasSimilarText } from '#src/fuzzy.ts';
import type { Minor } from '#src/money.ts';
import { dayOfMonth, monthOf, type IsoDate } from '#src/month.ts';
import { lower, type QueryField, type QueryOperator } from './language.ts';
import { parseQuery, type QueryNode, type QueryValue } from './parse.ts';
import { currentDay, dateRange, isRelative } from './relative.ts';

export interface Searchable {
  accountId: string;
  date: IsoDate;
  amount: Minor;
  payee: string;

  originalPayee?: string;
  memo: string;
  note?: string;
  tags?: readonly string[];

  categoryId?: string | null;
  splits?: readonly { categoryId: string; payee?: string }[];
  recurringId?: string | null;

  pending?: boolean;
}

export interface QueryNames {
  accounts: ReadonlyMap<string, string>;
  categories: ReadonlyMap<string, string>;
  schedules?: ReadonlyMap<string, string>;

  payeeTags?: ReadonlyMap<string, readonly string[]>;

  today?: IsoDate;
}

export const NO_NAMES: QueryNames = { accounts: new Map(), categories: new Map(), schedules: new Map() };

const tidy = (text: string) => text.toLowerCase().replaceAll(/\s+/g, ' ').trim();

function isTextMatch({ texts, operator, value }: { texts: readonly string[]; operator: QueryOperator; value: string }): boolean {
  const target = tidy(value);
  const isMatching = (text: string) => {
    switch (operator) {
      case '=':
      case '!=': {
        return tidy(text) === target;
      }
      case '~':
      case '!~': {
        return tidy(text).includes(target);
      }
      case '^': {
        return tidy(text).startsWith(target);
      }
      default: {
        return hasSimilarText(text, value);
      }
    }
  };

  return (operator === '!=' || operator === '!~') !== texts.some((text) => isMatching(text));
}

function isInOrder<T extends QueryValue>({ actual, operator, value }: { actual: T; operator: QueryOperator; value: T }): boolean {
  switch (operator) {
    case '<': {
      return actual < value;
    }
    case '<=': {
      return actual <= value;
    }
    case '>': {
      return actual > value;
    }
    case '>=': {
      return actual >= value;
    }
    case '!=': {
      return actual !== value;
    }
    default: {
      return actual === value;
    }
  }
}

function isInRange({ date, operator, range }: { date: IsoDate; operator: QueryOperator; range: { from: IsoDate; to: IsoDate } }): boolean {
  switch (operator) {
    case '<': {
      return date < range.from;
    }
    case '<=': {
      return date <= range.to;
    }
    case '>': {
      return date > range.to;
    }
    case '>=': {
      return date >= range.from;
    }
    case '!=': {
      return date < range.from || date > range.to;
    }
    default: {
      return date >= range.from && date <= range.to;
    }
  }
}

const payees = (item: Searchable) => [
  item.payee,
  ...(item.originalPayee === undefined ? [] : [item.originalPayee]),
  ...(item.splits ?? []).flatMap((split) => split.payee || []),
];

const isNoneTest = (operator: QueryOperator, value: QueryValue): boolean =>
  lower(String(value)) === 'none' && (operator === '=' || operator === '!=');

interface ScheduleMatchInput {
  id: string | null;
  operator: QueryOperator;
  value: string;
  names: QueryNames;
}

function isScheduleMatch({ id, operator, value, names }: ScheduleMatchInput): boolean {
  if (isNoneTest(operator, value)) {
    return (id === null) === (operator === '=');
  }
  return isTextMatch({ texts: id === null ? [] : [names.schedules?.get(id) ?? id], operator, value });
}

interface CategoryMatchInput {
  searchable: Searchable;
  operator: QueryOperator;
  value: string;
  names: QueryNames;
}

function isCategoryMatch({ searchable: { categoryId = null, splits = [] }, operator, value, names }: CategoryMatchInput): boolean {
  if (isNoneTest(operator, value)) {
    return (categoryId === null) === (operator === '=');
  }
  const ids = [categoryId, ...splits.map((split) => split.categoryId)];
  return isTextMatch({ texts: ids.flatMap((id) => (id === null ? [] : (names.categories.get(id) ?? ''))), operator, value });
}

function directionOf(amount: Minor): string {
  if (amount === 0) {
    return '';
  }
  return amount < 0 ? 'out' : 'in';
}

interface DateMatchInput {
  date: IsoDate;
  operator: QueryOperator;
  value: string;
  names: QueryNames;
}

const isDateMatch = ({ date, operator, value, names }: DateMatchInput): boolean =>
  isInRange({ date, operator, range: dateRange(value, names.today ?? currentDay()) });

interface MonthMatchInput {
  date: IsoDate;
  operator: QueryOperator;
  value: string;
  names: QueryNames;
}

const isMonthMatch = ({ date, operator, value, names }: MonthMatchInput): boolean =>
  isRelative(value) ? isDateMatch({ date, operator, value, names }) : isInOrder({ actual: monthOf(date), operator, value });

interface Comparison {
  item: Searchable;
  operator: QueryOperator;
  value: QueryValue;
  names: QueryNames;
}

type Compare = (comparison: Comparison) => boolean;

const comparingText =
  (textsOf: (item: Searchable, names: QueryNames) => readonly string[]): Compare =>
  ({ item, operator, value, names }) =>
    isTextMatch({ texts: textsOf(item, names), operator, value: value as string });

const COMPARES: Record<QueryField, Compare> = {
  payee: comparingText(payees),
  memo: comparingText((item) => [item.memo]),
  note: comparingText((item) => [item.note ?? '']),
  text: comparingText((item) => [...payees(item), item.memo]),
  tag: comparingText((item) => item.tags ?? []),
  'payee.tag': comparingText((item, names) => payees(item).flatMap((payee) => names.payeeTags?.get(payee) ?? [])),

  account: comparingText((item, names) => [names.accounts.get(item.accountId) ?? item.accountId]),
  schedule: ({ item, operator, value, names }) =>
    isScheduleMatch({ id: item.recurringId ?? null, operator, value: value as string, names }),
  category: ({ item, operator, value, names }) => isCategoryMatch({ searchable: item, operator, value: value as string, names }),
  amount: ({ item, operator, value }) => isInOrder({ actual: Math.abs(item.amount), operator, value: value as number }),
  direction: ({ item, operator, value }) => isInOrder({ actual: directionOf(item.amount), operator, value: value as string }),
  date: ({ item, operator, value, names }) => isDateMatch({ date: item.date, operator, value: value as string, names }),
  month: ({ item, operator, value, names }) => isMonthMatch({ date: item.date, operator, value: value as string, names }),
  day: ({ item, operator, value }) => isInOrder({ actual: dayOfMonth(item.date), operator, value: value as number }),
  settled: ({ item, operator, value }) => isInOrder({ actual: !item.pending, operator, value: value as boolean }),
  split: ({ item, operator, value }) => isInOrder({ actual: (item.splits ?? []).length > 0, operator, value: value as boolean }),
};

export function isQueryMatch({ query, item, names }: { query: QueryNode | null; item: Searchable; names: QueryNames }): boolean {
  if (query === null) {
    return true;
  }
  switch (query.type) {
    case 'and': {
      return isQueryMatch({ query: query.left, item, names }) && isQueryMatch({ query: query.right, item, names });
    }
    case 'or': {
      return isQueryMatch({ query: query.left, item, names }) || isQueryMatch({ query: query.right, item, names });
    }
    case 'not': {
      return !isQueryMatch({ query: query.node, item, names });
    }
    case 'text': {
      return isTextMatch({ texts: [...payees(item), item.memo], operator: '~', value: query.value });
    }
    case 'compare': {
      return COMPARES[query.field]({ item, operator: query.operator, value: query.value, names });
    }
    case 'in': {
      return query.values.some((value) => COMPARES[query.field]({ item, operator: '=', value, names }));
    }
  }
}

const parsedQueries = new Map<string, QueryNode | null>();

export function isQueryTextMatch({ text, item, names = NO_NAMES }: { text: string; item: Searchable; names?: QueryNames }): boolean {
  if (!parsedQueries.has(text)) {
    const parsed = parseQuery(text);
    parsedQueries.set(text, parsed.ok ? parsed.query : null);
  }
  const query = parsedQueries.get(text) as QueryNode | null;
  return query !== null && isQueryMatch({ query, item, names });
}
