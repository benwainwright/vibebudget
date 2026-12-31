import { type Account, type Transaction, compareText, RELATIVE_DATES, getCurrentMonth, findValueIfKnown } from '@budget/core';
import type { ValueField } from './types.ts';

interface Named {
  readonly name: string;
}

export interface SearchData {
  readonly payees?: readonly (Named & { readonly tags?: readonly string[] })[] | undefined;
  readonly categories?: readonly Named[] | undefined;
  readonly accounts?: readonly Account[] | undefined;
  readonly tags?: readonly { readonly tag: string }[] | undefined;
  readonly schedules?: readonly Named[] | undefined;
  readonly rows: readonly Transaction[];
}

const listNamesOf = (items: readonly Named[] = []) => items.map((item) => item.name);

const listPayeeNames = ({ payees }: SearchData) => listNamesOf(payees);

const listPayeeTags = ({ payees = [] }: SearchData) => [...new Set(payees.flatMap((payee) => payee.tags ?? []))].toSorted(compareText);

const VALUES: Partial<Record<ValueField, (data: SearchData) => string[]>> = {
  payee: listPayeeNames,
  text: listPayeeNames,
  memo: ({ rows }) => rows.map((row) => row.memo).filter(Boolean),
  note: ({ rows }) => rows.map((row) => row.note).filter(Boolean),
  category: ({ categories }) => ['none', 'Ready to Assign', 'Transfer', 'Split', ...listNamesOf(categories)],
  account: ({ accounts }) => ['all', ...listNamesOf(accounts)],
  transfer: ({ accounts = [] }) => listNamesOf(accounts.filter((account) => !account.closed)),
  schedule: ({ schedules }) => ['none', ...listNamesOf(schedules)],
  tag: ({ tags = [] }) => tags.map((tag) => tag.tag),
  'payee.tag': listPayeeTags,
  direction: () => ['in', 'out'],
  date: () => [...RELATIVE_DATES],
  month: () => ['this month', 'last month', 'next month', getCurrentMonth()],
};

export const searchValues = (field: ValueField, data: SearchData): string[] => findValueIfKnown(VALUES, field)?.(data) ?? [];
