import { INCOME_CATEGORY_ID, quoteValue, similarPayments, SPLIT_CATEGORY_ID, type Transaction } from '@budget/core';
import type { RecurringInput } from './pages/schedules/RecurringForm.tsx';
import type { RuleStart } from './pages/RulesPage.tsx';
import { toChoice } from './components/CategorySelect.tsx';

/**
 * A query that recognises transactions like this one: the payee, roughly,
 * and an amount within 10% either side in the same direction.
 */
export function queryFor(transaction: Transaction): string {
  return similarPayments(transaction.payee, [transaction.amount]);
}

/** The transaction's category, if it is one a rule can set. */
const usableCategory = (categoryId: string | null) => (categoryId === SPLIT_CATEGORY_ID ? null : categoryId);

export function ruleFrom(transaction: Transaction): RuleStart {
  return {
    name: transaction.payee || 'New rule',
    // Any amount to exactly this payee; with no payee, ones like it.
    query: transaction.payee.trim() === '' ? queryFor(transaction) : `payee = ${quoteValue(transaction.payee.trim())}`,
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
    isSalary: transaction.amount > 0 && categoryId === INCOME_CATEGORY_ID,
  };
}
