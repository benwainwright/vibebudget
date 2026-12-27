import { inTextOrder, valueFor, type PayeeSummary } from '@budget/core';
import type { Sorted } from '#src/lib/useSorting.ts';

export const SORT_KEYS = ['name', 'count', 'lastDate'] as const;

type PayeeOrder = Sorted<(typeof SORT_KEYS)[number]>;

export const USUAL_ORDER: PayeeOrder = { key: 'name', order: 'ascend' };

const compared = (first: PayeeSummary, second: PayeeSummary) => ({
  name: inTextOrder(first.name, second.name),
  count: first.count - second.count,
  lastDate: first.lastDate.localeCompare(second.lastDate),
});

export function inPayeeOrder(
  payees: readonly PayeeSummary[],
  { key, order }: PayeeOrder,
): PayeeSummary[] {
  const direction = order === 'ascend' ? 1 : -1;
  return payees.toSorted((first, second) => valueFor(compared(first, second), key) * direction);
}

export const tagsOf = (payees: readonly PayeeSummary[]): string[] =>
  [...new Set(payees.flatMap((payee) => payee.tags))].toSorted(inTextOrder);

interface MatchInput {
  payees: readonly PayeeSummary[];
  search: string;
  linked: string;
}

export function matchingPayees({ payees, search, linked }: MatchInput): PayeeSummary[] {
  const typed = search.trim().toLowerCase();
  const matching = payees.filter(
    (payee) =>
      payee.name.toLowerCase().includes(typed) || payee.tags.some((tag) => tag.includes(typed)),
  );
  return [
    ...matching.filter((payee) => payee.name === linked),
    ...matching.filter((payee) => payee.name !== linked),
  ];
}
