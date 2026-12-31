import { compareText, getValue, type PayeeSummary } from '@budget/core';
import type { Sorted } from '#src/lib/useSorting.ts';

export const SORT_KEYS = ['name', 'count', 'lastDate'] as const;

type PayeeOrder = Sorted<(typeof SORT_KEYS)[number]>;

export const USUAL_ORDER: PayeeOrder = { key: 'name', order: 'ascend' };

const buildComparison = (first: PayeeSummary, second: PayeeSummary) => ({
  name: compareText(first.name, second.name),
  count: first.count - second.count,
  lastDate: first.lastDate.localeCompare(second.lastDate),
});

export function arrangePayees(payees: readonly PayeeSummary[], { key, order }: PayeeOrder): PayeeSummary[] {
  const direction = order === 'ascend' ? 1 : -1;
  return payees.toSorted((first, second) => getValue(buildComparison(first, second), key) * direction);
}

interface MatchInput {
  payees: readonly PayeeSummary[];
  search: string;
  linked: string;
}

export function listMatchingPayees({ payees, search, linked }: MatchInput): PayeeSummary[] {
  const typed = search.trim().toLowerCase();
  const matching = payees.filter((payee) => payee.name.toLowerCase().includes(typed) || payee.tags.some((tag) => tag.includes(typed)));
  return [...matching.filter((payee) => payee.name === linked), ...matching.filter((payee) => payee.name !== linked)];
}
