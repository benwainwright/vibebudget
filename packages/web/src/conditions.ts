import {
  INCOME_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  type Account,
  type Category,
  type Condition,
  type Direction,
  type Frequency,
  type TextField,
  type TextOperator,
} from '@budget/core';
import { money } from './format.ts';

export const CONDITION_LABELS: Record<Condition['type'], string> = {
  text: 'Text',
  amount: 'Amount',
  date: 'Date',
  day_of_month: 'Day of month',
  account: 'Account',
};

export const FIELD_LABELS: Record<TextField, string> = { payee: 'Payee', memo: 'Memo', either: 'Payee or memo' };

export const OPERATOR_LABELS: Record<TextOperator, string> = {
  contains: 'contains',
  is: 'is',
  starts_with: 'starts with',
  fuzzy: 'roughly matches',
};

export const DIRECTION_LABELS: Record<Direction, string> = { outflow: 'Money out', inflow: 'Money in', either: 'Any amount' };

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  once: 'One-off',
  weekly: 'Weekly',
  fortnightly: 'Fortnightly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  yearly: 'Yearly',
};

/** A new condition of the given type, with sensible starting values. */
export function blankCondition(type: Condition['type'], accounts: Account[] = []): Condition {
  switch (type) {
    case 'text':
      return { type, field: 'payee', operator: 'fuzzy', value: '' };
    case 'amount':
      return { type, direction: 'outflow', min: null, max: null };
    case 'date':
      return { type, from: null, to: null };
    case 'day_of_month':
      return { type, from: 1, to: 31 };
    case 'account':
      return { type, accountId: accounts[0]?.id ?? '' };
  }
}

const ordinal = (day: number) => {
  const suffix = day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th';
  return `${day}${suffix}`;
};

function range(from: string | null, to: string | null, noun: string) {
  if (from !== null && to !== null) return `${noun} between ${from} and ${to}`;
  if (from !== null) return `${noun} from ${from}`;
  if (to !== null) return `${noun} up to ${to}`;
  return `${noun} of any size`;
}

/** A short English description, such as "Payee roughly matches “londis”". */
export function describeCondition(condition: Condition, accounts: Account[]): string {
  const said = describeTest(condition, accounts);
  return condition.not ? `Not: ${said}` : said;
}

/** Each condition on a line of its own, those that start another way to match beginning “Or”. */
export function describeConditions(conditions: readonly Condition[], accounts: Account[]): string[] {
  return conditions.map((condition, index) =>
    index > 0 && condition.join === 'or' ? `Or ${describeCondition(condition, accounts)}` : describeCondition(condition, accounts),
  );
}

function describeTest(condition: Condition, accounts: Account[]): string {
  switch (condition.type) {
    case 'text':
      return `${FIELD_LABELS[condition.field]} ${OPERATOR_LABELS[condition.operator]} “${condition.value}”`;
    case 'amount': {
      const noun = condition.direction === 'either' ? 'Amount' : DIRECTION_LABELS[condition.direction];
      const format = (value: number | null) => (value === null ? null : money(value));
      if (condition.min !== null && condition.min === condition.max) return `${noun} of exactly ${money(condition.min)}`;
      return range(format(condition.min), format(condition.max), noun);
    }
    case 'date':
      if (condition.from === null && condition.to === null) return 'Any date';
      return condition.from === null
        ? `On or before ${condition.to}`
        : condition.to === null
          ? `On or after ${condition.from}`
          : `Between ${condition.from} and ${condition.to}`;
    case 'day_of_month':
      return `Between the ${ordinal(condition.from)} and ${ordinal(condition.to)} of the month`;
    case 'account':
      return `In ${accounts.find((account) => account.id === condition.accountId)?.name ?? 'a deleted account'}`;
  }
}

/** A category's name; `transfer:<account>` names a transfer to or from that account. */
export function categoryName(categoryId: string | null, categories: Category[], accounts: Account[] = []): string {
  if (categoryId === null) return 'No category';
  if (categoryId.startsWith(`${TRANSFER_CATEGORY_ID}:`)) {
    const accountId = categoryId.slice(TRANSFER_CATEGORY_ID.length + 1);
    return `Transfer: ${accounts.find((account) => account.id === accountId)?.name ?? 'another account'}`;
  }
  if (categoryId === INCOME_CATEGORY_ID) return 'Ready to Assign';
  if (categoryId === TRANSFER_CATEGORY_ID) return 'Transfer between accounts';
  return categories.find((category) => category.id === categoryId)?.name ?? 'Unknown category';
}

/** Moves an item one place up or down, for the reorder buttons. */
export function moved<T>(items: readonly T[], index: number, by: -1 | 1): T[] {
  const next = [...items];
  const [item] = next.splice(index, 1) as [T];
  next.splice(index + by, 0, item);
  return next;
}

/** The first problem the API's own schema finds in a form, so mistakes show before anything is sent. */
export function firstProblem(result: { success: boolean; error?: { issues: { message: string }[] } }): string | null {
  return result.success ? null : (result.error as { issues: { message: string }[] }).issues[0]!.message;
}
