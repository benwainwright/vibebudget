import type { Minor } from './money.ts';
import type { IsoDate } from './month.ts';
import { amountClauses, quoteValue } from './query/index.ts';

/**
 * Conditions are how rules and schedules picked out transactions before they
 * used the query language (query/). They're kept to convert old data and
 * exports, with `conditionsToQuery`. Each condition after the first
 * joins the one before with AND or OR, AND binding tighter, and any
 * condition can be turned around with NOT.
 */

export type TextField = 'payee' | 'memo' | 'either';

export type TextOperator = 'contains' | 'is' | 'starts_with' | 'fuzzy';

export type Direction = 'outflow' | 'inflow' | 'either';

export type Join = 'and' | 'or';

/** What every condition can have. */
interface ConditionBase {
  /** Matches when the condition doesn't. */
  not?: boolean;
  /** How it joins the condition before: AND unless it says OR. The first's is ignored. */
  join?: Join;
}

export interface TextCondition extends ConditionBase {
  type: 'text';
  field: TextField;
  operator: TextOperator;
  value: string;
}

/** Compares the size of the amount, ignoring its sign. Either bound may be left open. */
export interface AmountCondition extends ConditionBase {
  type: 'amount';
  direction: Direction;
  min: Minor | null;
  max: Minor | null;
}

/** Inclusive dates. Either bound may be left open. */
export interface DateCondition extends ConditionBase {
  type: 'date';
  from: IsoDate | null;
  to: IsoDate | null;
}

/** Inclusive days of the month. A range such as 28 to 3 wraps over the month end. */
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

/**
 * The conditions split at each OR, so that a transaction matches when it
 * meets every condition in any one group.
 */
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

/** One condition as query clauses, joined with `and` or bracketed `or`. */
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

/**
 * The query that matches what a list of conditions did, for rules and
 * schedules made before the query language. Accounts are named, as the
 * query language names them.
 */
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
