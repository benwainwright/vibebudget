import { type ScheduleSuggestion, INCOME_CATEGORY_ID } from '@budget/core';
import type { RecurringInput } from '#src/components/domain/payments/RecurringForm/recurring-input.ts';

export const buildScheduleFromSuggestion = (suggestion: ScheduleSuggestion): RecurringInput => ({
  name: suggestion.name,
  frequency: suggestion.frequency,
  categoryId: suggestion.categoryId,
  query: suggestion.query,
  amount: suggestion.amount,
  anchorDate: suggestion.lastDate,
  nextDate: null,
  isSalary: suggestion.amount > 0 && suggestion.categoryId === INCOME_CATEGORY_ID,
});
