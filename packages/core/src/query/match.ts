import { hasText } from '#src/text.ts';
import { hasSimilarText } from '#src/fuzzy.ts';
import { getValue } from '#src/lookup.ts';
import type { Minor } from '#src/money.ts';
import { computeDayOfMonth, getMonthOf, type IsoDate } from '#src/month.ts';
import { TRANSFER_CATEGORY_ID } from '#src/types.ts';
import { toLowerCase, type EmptiableField, type QueryField, type QueryOperator } from './language.ts';
import { parseQuery, type QueryNode, type QueryValue } from './parse.ts';
import { getCurrentDay, findDateRange, isRelative } from './relative.ts';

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

export const isSameText = (text: string, value: string) => tidy(text) === tidy(value);

const isTextIncluding = (text: string, value: string) => tidy(text).includes(tidy(value));

const TEXT_MATCHES: Record<QueryOperator, (text: string, value: string) => boolean> = {
  '=': isSameText,
  '!=': isSameText,
  '~': isTextIncluding,
  '!~': isTextIncluding,
  '^': (text, value) => tidy(text).startsWith(tidy(value)),
  '~~': hasSimilarText,
  '<': hasSimilarText,
  '<=': hasSimilarText,
  '>': hasSimilarText,
  '>=': hasSimilarText,
  in: hasSimilarText,
};

function isTextMatch({ texts, operator, value }: { texts: readonly string[]; operator: QueryOperator; value: string }): boolean {
  return (operator === '!=' || operator === '!~') !== texts.some((text) => getValue(TEXT_MATCHES, operator)(text, value));
}

const isSame = (actual: QueryValue, value: QueryValue) => actual === value;

const ORDER_MATCHES: Record<QueryOperator, (actual: QueryValue, value: QueryValue) => boolean> = {
  '<': (actual, value) => actual < value,
  '<=': (actual, value) => actual <= value,
  '>': (actual, value) => actual > value,
  '>=': (actual, value) => actual >= value,
  '!=': (actual, value) => actual !== value,
  '=': isSame,
  '~': isSame,
  '!~': isSame,
  '^': isSame,
  '~~': isSame,
  in: isSame,
};

const isInOrder = ({ actual, operator, value }: { actual: QueryValue; operator: QueryOperator; value: QueryValue }): boolean =>
  getValue(ORDER_MATCHES, operator)(actual, value);

interface DateRange {
  from: IsoDate;
  to: IsoDate;
}

const isWithin = (date: IsoDate, { from, to }: DateRange) => date >= from && date <= to;

const RANGE_MATCHES: Record<QueryOperator, (date: IsoDate, range: DateRange) => boolean> = {
  '<': (date, { from }) => date < from,
  '<=': (date, { to }) => date <= to,
  '>': (date, { to }) => date > to,
  '>=': (date, { from }) => date >= from,
  '!=': (date, { from, to }) => date < from || date > to,
  '=': isWithin,
  '~': isWithin,
  '!~': isWithin,
  '^': isWithin,
  '~~': isWithin,
  in: isWithin,
};

const isInRange = ({ date, operator, range }: { date: IsoDate; operator: QueryOperator; range: DateRange }): boolean =>
  getValue(RANGE_MATCHES, operator)(date, range);

export type PayeeAndMemo = Pick<Searchable, 'payee' | 'originalPayee' | 'splits' | 'memo'>;

export const listPayees = (item: PayeeAndMemo) => [
  item.payee,
  ...(item.originalPayee === undefined ? [] : [item.originalPayee]),
  ...(item.splits ?? []).flatMap((split) => (hasText(split.payee) ? split.payee : [])),
];

export const isAllAccounts = (value: QueryValue): boolean => toLowerCase(String(value)) === 'all';

const isNoneTest = (operator: QueryOperator, value: QueryValue): boolean =>
  toLowerCase(String(value)) === 'none' && (operator === '=' || operator === '!=');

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

interface AccountMatchInput {
  id: string;
  operator: QueryOperator;
  value: string;
  names: QueryNames;
}

function isAccountMatch({ id, operator, value, names }: AccountMatchInput): boolean {
  const isEvery = isAllAccounts(value) && (operator === '=' || operator === '!=');
  return isEvery ? operator === '=' : isTextMatch({ texts: [names.accounts.get(id) ?? id], operator, value });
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

function getDirectionOf(amount: Minor): string {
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
  isInRange({ date, operator, range: findDateRange(value, names.today ?? getCurrentDay()) });

interface MonthMatchInput {
  date: IsoDate;
  operator: QueryOperator;
  value: string;
  names: QueryNames;
}

const isMonthMatch = ({ date, operator, value, names }: MonthMatchInput): boolean =>
  isRelative(value) ? isDateMatch({ date, operator, value, names }) : isInOrder({ actual: getMonthOf(date), operator, value });

interface Comparison {
  item: Searchable;
  operator: QueryOperator;
  value: QueryValue;
  names: QueryNames;
}

type Compare = (comparison: Comparison) => boolean;

type TextsOf = (item: Searchable, names: QueryNames) => readonly string[];

const listMemos: TextsOf = (item) => [item.memo];
const listNotes: TextsOf = (item) => [item.note ?? ''];
const listPayeesAndMemos = (item: Searchable) => [...listPayees(item), item.memo];
const listTags: TextsOf = (item) => item.tags ?? [];
const listPayeeTags: TextsOf = (item, names) => listPayees(item).flatMap((payee) => names.payeeTags?.get(payee) ?? []);

const CONTENTS: Record<EmptiableField, TextsOf> = {
  payee: listPayees,
  memo: listMemos,
  text: listPayeesAndMemos,
  note: listNotes,
  tag: listTags,
  'payee.tag': listPayeeTags,
  category: ({ categoryId }) => [categoryId ?? ''],
  schedule: ({ recurringId }) => [recurringId ?? ''],
};

const isEmpty = ({ field, item, names }: { field: EmptiableField; item: Searchable; names: QueryNames }): boolean =>
  getValue(CONTENTS, field)(item, names).every((text) => tidy(text) === '');

const createTextComparison =
  (textsOf: TextsOf): Compare =>
  ({ item, operator, value, names }) =>
    isTextMatch({ texts: textsOf(item, names), operator, value: String(value) });

const COMPARES: Record<QueryField, Compare> = {
  payee: createTextComparison(listPayees),
  memo: createTextComparison(listMemos),
  note: createTextComparison(listNotes),
  text: createTextComparison(listPayeesAndMemos),
  tag: createTextComparison(listTags),
  'payee.tag': createTextComparison(listPayeeTags),

  account: ({ item, operator, value, names }) => isAccountMatch({ id: item.accountId, operator, value: String(value), names }),
  schedule: ({ item, operator, value, names }) => isScheduleMatch({ id: item.recurringId ?? null, operator, value: String(value), names }),
  category: ({ item, operator, value, names }) => isCategoryMatch({ searchable: item, operator, value: String(value), names }),
  amount: ({ item, operator, value }) => isInOrder({ actual: Math.abs(item.amount), operator, value }),
  direction: ({ item, operator, value }) => isInOrder({ actual: getDirectionOf(item.amount), operator, value }),
  date: ({ item, operator, value, names }) => isDateMatch({ date: item.date, operator, value: String(value), names }),
  month: ({ item, operator, value, names }) => isMonthMatch({ date: item.date, operator, value: String(value), names }),
  day: ({ item, operator, value }) => isInOrder({ actual: computeDayOfMonth(item.date), operator, value }),
  settled: ({ item, operator, value }) => isInOrder({ actual: item.pending !== true, operator, value }),
  split: ({ item, operator, value }) => isInOrder({ actual: (item.splits ?? []).length > 0, operator, value }),
  transfer: ({ item, operator, value }) => isInOrder({ actual: item.categoryId === TRANSFER_CATEGORY_ID, operator, value }),
};

export type QueryClause = Exclude<QueryNode, { type: 'and' | 'or' | 'not' }>;

interface ClauseMatchInput {
  clause: QueryClause;
  item: Searchable;
  names: QueryNames;
}

export function isClauseMatch({ clause, item, names }: ClauseMatchInput): boolean {
  switch (clause.type) {
    case 'text': {
      return isTextMatch({ texts: listPayeesAndMemos(item), operator: '~', value: clause.value });
    }
    case 'compare': {
      return COMPARES[clause.field]({ item, operator: clause.operator, value: clause.value, names });
    }
    case 'empty': {
      return isEmpty({ field: clause.field, item, names });
    }
    case 'in': {
      return clause.values.some((value) => COMPARES[clause.field]({ item, operator: '=', value, names }));
    }
  }
}

export function isQueryMatch({ query, item, names }: { query: QueryNode | null; item: Searchable; names: QueryNames }): boolean {
  if (query === null) {
    return true;
  }
  if ('left' in query) {
    const isLeftMatch = isQueryMatch({ query: query.left, item, names });
    const isDecided = isLeftMatch === (query.type === 'or');
    return isDecided ? isLeftMatch : isQueryMatch({ query: query.right, item, names });
  }
  return query.type === 'not' ? !isQueryMatch({ query: query.node, item, names }) : isClauseMatch({ clause: query, item, names });
}

const parsedQueries = new Map<string, QueryNode | null>();

export function parseOnce(text: string): QueryNode | null {
  const known = parsedQueries.get(text);
  if (known !== undefined) {
    return known;
  }
  const parsed = parseQuery(text);
  const query = parsed.ok ? parsed.query : null;
  parsedQueries.set(text, query);
  return query;
}

export function isQueryTextMatch({ text, item, names = NO_NAMES }: { text: string; item: Searchable; names?: QueryNames }): boolean {
  const query = parseOnce(text);
  return query !== null && isQueryMatch({ query, item, names });
}
