import {
  INCOME_CATEGORY_ID,
  originalPayee,
  quoteValue,
  similarPayments,
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  type Transaction,
} from '@budget/core';
import type { RecurringInput } from './pages/schedules/RecurringForm.tsx';
import type { RuleStart } from './pages/RulesPage.tsx';
import { toChoice } from './components/CategorySelect.tsx';

export function queryFor(transaction: Transaction): string {
  return similarPayments(originalPayee(transaction), [transaction.amount]);
}

const usableCategory = (categoryId: string | null) => (categoryId === SPLIT_CATEGORY_ID ? null : categoryId);

export function ruleFrom(transaction: Transaction): RuleStart {
  const payee = originalPayee(transaction).trim();
  return {
    name: payee || 'New rule',
    query: payee === '' ? queryFor(transaction) : `payee = ${quoteValue(payee)}`,
    categoryId: toChoice(usableCategory(transaction.categoryId), transaction.transferAccountId),
  };
}

export function scheduleFrom(transaction: Transaction): RecurringInput {
  const categoryId = transaction.categoryId === TRANSFER_CATEGORY_ID ? null : usableCategory(transaction.categoryId);
  return {
    name: originalPayee(transaction) || 'New scheduled transaction',
    frequency: 'monthly',
    categoryId,
    query: queryFor(transaction),
    amount: transaction.amount,
    anchorDate: transaction.date,
    nextDate: null,
    isSalary: transaction.amount > 0 && categoryId === INCOME_CATEGORY_ID,
  };
}
