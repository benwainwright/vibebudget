import { inTextOrder, type PayeeSummary } from '@budget/core';

export const tagsOf = (payees: readonly PayeeSummary[]): string[] =>
  [...new Set(payees.flatMap((payee) => payee.tags))].toSorted(inTextOrder);

interface MatchInput {
  payees: readonly PayeeSummary[];
  search: string;
  linked: string;
}

export function matchingPayees({ payees, search, linked }: MatchInput): PayeeSummary[] {
  const typed = search.trim().toLowerCase();
  const matching = payees.filter((payee) => payee.name.toLowerCase().includes(typed) || payee.tags.some((tag) => tag.includes(typed)));
  return [...matching.filter((payee) => payee.name === linked), ...matching.filter((payee) => payee.name !== linked)];
}
