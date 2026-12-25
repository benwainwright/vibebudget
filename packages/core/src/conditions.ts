import type { Minor } from './money.ts';
import type { IsoDate } from './month.ts';
import { amountClauses, quoteValue } from './query/index.ts';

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

function conditionGroups<T extends Condition>(conditions: readonly T[]): T[][] {
  const groups: T[][] = [];
  conditions.forEach((condition, index) => {
    if (index === 0 || condition.join === 'or') groups.push([condition]);
    else (groups.at(-1) as T[]).push(condition);
  });
  return groups;
}

const TEXT_SYMBOLS: Record<TextOperator, string> = { contains: '~', is: '=', starts_with: '^', fuzzy: '~~' };
const TEXT_FIELD_NAMES: Record<TextField, string> = { payee: 'payee', memo: 'memo', either: 'text' };

function conditionClause(condition: Condition, accountName: (id: string) => string): string {
  switch (condition.type) {
    case 'text':
      return `${TEXT_FIELD_NAMES[condition.field]} ${TEXT_SYMBOLS[condition.operator]} ${quoteValue(condition.value)}`;
    case 'amount': {
      const parts = amountClauses(
        condition.direction === 'either' ? null : condition.direction === 'outflow',
        condition.min,
        condition.max,
      );
      return parts.length > 0 ? parts.join(' and ') : 'amount >= 0';
    }
    case 'date': {
      const parts = [
        ...(condition.from === null ? [] : [`date >= ${condition.from}`]),
        ...(condition.to === null ? [] : [`date <= ${condition.to}`]),
      ];
      return parts.length > 0 ? parts.join(' and ') : 'date >= 0001-01-01';
    }
    case 'day_of_month':
      if (condition.from === condition.to) return `day = ${String(condition.from)}`;
      return condition.from < condition.to
        ? `day >= ${String(condition.from)} and day <= ${String(condition.to)}`
        : `(day >= ${String(condition.from)} or day <= ${String(condition.to)})`;
    case 'account':
      return `account = ${quoteValue(accountName(condition.accountId))}`;
  }
}

export function conditionsToQuery(conditions: readonly Condition[], accountName: (id: string) => string = (id) => id): string {
  const groups = conditionGroups(conditions).map((group) =>
    group
      .map((condition) => {
        const clause = conditionClause(condition, accountName);
        if (!condition.not) return clause;
        return clause.includes(' ') && !clause.startsWith('(') && / (and|or) /.test(clause) ? `not (${clause})` : `not ${clause}`;
      })
      .join(' and '),
  );
  return groups.length > 1 ? groups.map((group) => (/ and /.test(group) ? `(${group})` : group)).join(' or ') : (groups[0] ?? '');
}
