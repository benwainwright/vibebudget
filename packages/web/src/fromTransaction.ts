import { conditionsToQuery, INCOME_CATEGORY_ID, SPLIT_CATEGORY_ID, type Condition, type Transaction } from '@budget/core';
import type { RecurringInput } from './pages/RecurringPage.tsx';
import type { RuleStart } from './pages/RulesPage.tsx';
import { toChoice } from './components/CategorySelect.tsx';

/**
 * A query that recognises transactions like this one: the payee, roughly,
 * and an amount within 10% either side in the same direction.
 */
export function queryFor(transaction: Transaction): string {
  const size = Math.abs(transaction.amount);
  const conditions: Condition[] = [];
  if (transaction.payee.trim() !== '') {
    conditions.push({ type: 'text', field: 'payee', operator: 'fuzzy', value: transaction.payee.trim() });
  }
  conditions.push({
    type: 'amount',
    direction: transaction.amount < 0 ? 'outflow' : 'inflow',
    min: Math.floor(size * 0.9),
    max: Math.ceil(size * 1.1),
  });
  return conditionsToQuery(conditions);
}

/** The transaction's category, if it is one a rule can set. */
const usableCategory = (categoryId: string | null) => (categoryId === SPLIT_CATEGORY_ID ? null : categoryId);

export function ruleFrom(transaction: Transaction): RuleStart {
  return {
    name: transaction.payee || 'New rule',
    query: queryFor(transaction),
    categoryId: toChoice(usableCategory(transaction.categoryId), transaction.transferAccountId),
  };
}

export function scheduleFrom(transaction: Transaction): RecurringInput {
  const categoryId = usableCategory(transaction.categoryId);
  return {
    name: transaction.payee || 'New scheduled transaction',
    frequency: 'monthly',
    categoryId,
    query: queryFor(transaction),
    amount: transaction.amount,
    anchorDate: transaction.date,
    nextDate: null,
    matchFrom: null,
    endDate: null,
    isSalary: transaction.amount > 0 && categoryId === INCOME_CATEGORY_ID,
  };
}
