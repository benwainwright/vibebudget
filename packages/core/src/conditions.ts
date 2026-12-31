import { requirePresent, getValue } from './lookup.ts';
import type { Minor } from './money.ts';
import type { IsoDate } from './month.ts';
import { listAmountClauses } from './query/build.ts';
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

export type Condition = TextCondition | AmountCondition | DateCondition | DayOfMonthCondition | AccountCondition;

function groupConditions<Value extends Condition>(conditions: readonly Value[]): Value[][] {
  const groups: Value[][] = [];
  for (const [index, condition] of conditions.entries()) {
    if (index === 0 || condition.join === 'or') {
      groups.push([condition]);
    } else {
      requirePresent(groups.at(-1)).push(condition);
    }
  }
  return groups;
}

const TEXT_SYMBOLS: Record<TextOperator, string> = { contains: '~', is: '=', starts_with: '^', fuzzy: '~~' };
const TEXT_FIELD_NAMES: Record<TextField, string> = { payee: 'payee', memo: 'memo', either: 'text' };

const describeTextClause = ({ field, operator, value }: TextCondition): string =>
  `${getValue(TEXT_FIELD_NAMES, field)} ${getValue(TEXT_SYMBOLS, operator)} ${quoteValue(value)}`;

function describeAmountClause({ direction, min, max }: AmountCondition): string {
  const parts = listAmountClauses({ outflow: direction === 'either' ? null : direction === 'outflow', min, max });
  return parts.length > 0 ? parts.join(' and ') : 'amount >= 0';
}

function describeDateClause({ from, to }: DateCondition): string {
  const parts = [...(from === null ? [] : [`date >= ${from}`]), ...(to === null ? [] : [`date <= ${to}`])];
  return parts.length > 0 ? parts.join(' and ') : 'date >= 0001-01-01';
}

function describeDayOfMonthClause({ from, to }: DayOfMonthCondition): string {
  if (from === to) {
    return `day = ${String(from)}`;
  }
  return from < to ? `day >= ${String(from)} and day <= ${String(to)}` : `(day >= ${String(from)} or day <= ${String(to)})`;
}

function describeConditionClause(condition: Condition, accountName: (id: string) => string): string {
  switch (condition.type) {
    case 'text': {
      return describeTextClause(condition);
    }
    case 'amount': {
      return describeAmountClause(condition);
    }
    case 'date': {
      return describeDateClause(condition);
    }
    case 'day_of_month': {
      return describeDayOfMonthClause(condition);
    }
    case 'account': {
      return `account = ${quoteValue(accountName(condition.accountId))}`;
    }
  }
}

export function convertConditionsToQuery(conditions: readonly Condition[], accountName: (id: string) => string): string {
  const groups = groupConditions(conditions).map((group) =>
    group
      .map((condition) => {
        const clause = describeConditionClause(condition, accountName);
        if (condition.not !== true) {
          return clause;
        }
        return clause.includes(' ') && !clause.startsWith('(') && / (and|or) /.test(clause) ? `not (${clause})` : `not ${clause}`;
      })
      .join(' and '),
  );
  return groups.length > 1 ? groups.map((group) => (group.includes(' and ') ? `(${group})` : group)).join(' or ') : (groups[0] ?? '');
}
