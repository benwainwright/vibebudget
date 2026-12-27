import { required, valueFor } from './lookup.ts';
import type { Minor } from './money.ts';
import type { IsoDate } from './month.ts';
import { amountClauses } from './query/build.ts';
import { quoteValue } from './query/complete.ts';

export type TextField = 'payee' | 'memo' | 'either';

export type TextOperator = 'contains' | 'is' | 'starts_with' | 'fuzzy';

export type Direction = 'outflow' | 'inflow' | 'either';

export type Join = 'and' | 'or';

interface ConditionBase {
  not?: boolean;
  join?: Join;
}

export interface TextCondition extends ConditionBase {
  type: 'text';
  field: TextField;
  operator: TextOperator;
  value: string;
}

export interface AmountCondition extends ConditionBase {
  type: 'amount';
  direction: Direction;
  min: Minor | null;
  max: Minor | null;
}

export interface DateCondition extends ConditionBase {
  type: 'date';
  from: IsoDate | null;
  to: IsoDate | null;
}

export interface DayOfMonthCondition extends ConditionBase {
  type: 'day_of_month';
  from: number;
  to: number;
}

export interface AccountCondition extends ConditionBase {
  type: 'account';
  accountId: string;
}

export type Condition =
  TextCondition | AmountCondition | DateCondition | DayOfMonthCondition | AccountCondition;

function conditionGroups<T extends Condition>(conditions: readonly T[]): T[][] {
  const groups: T[][] = [];
  for (const [index, condition] of conditions.entries()) {
    if (index === 0 || condition.join === 'or') {
      groups.push([condition]);
    } else {
      required(groups.at(-1)).push(condition);
    }
  }
  return groups;
}

const TEXT_SYMBOLS: Record<TextOperator, string> = {
  contains: '~',
  is: '=',
  starts_with: '^',
  fuzzy: '~~',
};
const TEXT_FIELD_NAMES: Record<TextField, string> = {
  payee: 'payee',
  memo: 'memo',
  either: 'text',
};

const textClause = ({ field, operator, value }: TextCondition): string =>
  `${valueFor(TEXT_FIELD_NAMES, field)} ${valueFor(TEXT_SYMBOLS, operator)} ${quoteValue(value)}`;

function amountClause({ direction, min, max }: AmountCondition): string {
  const parts = amountClauses({
    outflow: direction === 'either' ? null : direction === 'outflow',
    min,
    max,
  });
  return parts.length > 0 ? parts.join(' and ') : 'amount >= 0';
}

function dateClause({ from, to }: DateCondition): string {
  const parts = [
    ...(from === null ? [] : [`date >= ${from}`]),
    ...(to === null ? [] : [`date <= ${to}`]),
  ];
  return parts.length > 0 ? parts.join(' and ') : 'date >= 0001-01-01';
}

function dayOfMonthClause({ from, to }: DayOfMonthCondition): string {
  if (from === to) {
    return `day = ${String(from)}`;
  }
  return from < to
    ? `day >= ${String(from)} and day <= ${String(to)}`
    : `(day >= ${String(from)} or day <= ${String(to)})`;
}

function conditionClause(condition: Condition, accountName: (id: string) => string): string {
  switch (condition.type) {
    case 'text': {
      return textClause(condition);
    }
    case 'amount': {
      return amountClause(condition);
    }
    case 'date': {
      return dateClause(condition);
    }
    case 'day_of_month': {
      return dayOfMonthClause(condition);
    }
    case 'account': {
      return `account = ${quoteValue(accountName(condition.accountId))}`;
    }
  }
}

export function conditionsToQuery(
  conditions: readonly Condition[],
  accountName: (id: string) => string,
): string {
  const groups = conditionGroups(conditions).map((group) =>
    group
      .map((condition) => {
        const clause = conditionClause(condition, accountName);
        if (condition.not !== true) {
          return clause;
        }
        return clause.includes(' ') && !clause.startsWith('(') && / (and|or) /.test(clause)
          ? `not (${clause})`
          : `not ${clause}`;
      })
      .join(' and '),
  );
  return groups.length > 1
    ? groups.map((group) => (/ and /.test(group) ? `(${group})` : group)).join(' or ')
    : (groups[0] ?? '');
}
