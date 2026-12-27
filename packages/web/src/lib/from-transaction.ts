import {
  type Transaction,
  similarPayments,
  originalPayee,
  SPLIT_CATEGORY_ID,
  quoteValue,
  TRANSFER_CATEGORY_ID,
  INCOME_CATEGORY_ID,
} from '@budget/core';
import type { RuleStart } from '#src/components/domain/rules/RuleForm/types.ts';
import { toChoice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import type { RecurringInput } from '#src/components/domain/payments/RecurringForm/recurring-input.ts';

export function queryFor(transaction: Transaction): string {
  return similarPayments(originalPayee(transaction), [transaction.amount]);
}

const usableCategory = (categoryId: string | null) =>
  categoryId === SPLIT_CATEGORY_ID ? null : categoryId;

export function ruleFrom(transaction: Transaction): RuleStart {
  const payee = originalPayee(transaction).trim();
  return {
    name: payee || 'New rule',
    query: payee === '' ? queryFor(transaction) : `payee = ${quoteValue(payee)}`,
    categoryId: toChoice(usableCategory(transaction.categoryId), transaction.transferAccountId),
  };
}

export function scheduleFrom(transaction: Transaction): RecurringInput {
  const categoryId =
    transaction.categoryId === TRANSFER_CATEGORY_ID ? null : usableCategory(transaction.categoryId);
  return {
    name: originalPayee(transaction) || 'New scheduled payment',
    frequency: 'monthly',
    categoryId,
    query: queryFor(transaction),
    amount: transaction.amount,
    anchorDate: transaction.date,
    nextDate: null,
    isSalary: transaction.amount > 0 && categoryId === INCOME_CATEGORY_ID,
  };
}
