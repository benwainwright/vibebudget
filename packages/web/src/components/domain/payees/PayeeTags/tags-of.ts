import { inTextOrder, type PayeeSummary } from '@budget/core';

export const tagsOf = (payees: readonly PayeeSummary[]): string[] =>
  [...new Set(payees.flatMap((payee) => payee.tags))].toSorted(inTextOrder);
