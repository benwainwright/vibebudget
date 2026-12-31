import {
  type Transaction,
  getSimilarPayments,
  getOriginalPayee,
  SPLIT_CATEGORY_ID,
  quoteValue,
  TRANSFER_CATEGORY_ID,
  INCOME_CATEGORY_ID,
} from '@budget/core';
import type { RuleStart } from '#src/components/domain/rules/RuleForm/types.ts';
import { toChoice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import type { RecurringInput } from '#src/components/domain/payments/RecurringForm/recurring-input.ts';

export function getQueryFor(transaction: Transaction): string {
  return getSimilarPayments(getOriginalPayee(transaction), [transaction.amount]);
}

const findUsableCategory = (categoryId: string | null) => (categoryId === SPLIT_CATEGORY_ID ? null : categoryId);

export function toRule(transaction: Transaction): RuleStart {
  const payee = getOriginalPayee(transaction).trim();
  return {
    name: payee || 'New rule',
    query: payee === '' ? getQueryFor(transaction) : `payee = ${quoteValue(payee)}`,
    categoryId: toChoice(findUsableCategory(transaction.categoryId), transaction.transferAccountId),
  };
}

export function buildScheduleFrom(transaction: Transaction): RecurringInput {
  const categoryId = transaction.categoryId === TRANSFER_CATEGORY_ID ? null : findUsableCategory(transaction.categoryId);
  return {
    name: getOriginalPayee(transaction) || 'New scheduled payment',
    frequency: 'monthly',
    categoryId,
    query: getQueryFor(transaction),
    amount: transaction.amount,
    anchorDate: transaction.date,
    nextDate: null,
    isSalary: transaction.amount > 0 && categoryId === INCOME_CATEGORY_ID,
  };
}
