import { compareText, type PayeeSummary } from '@budget/core';

export const listTagsOf = (payees: readonly PayeeSummary[]): string[] =>
  [...new Set(payees.flatMap((payee) => payee.tags))].toSorted(compareText);
