import {
  type Account,
  type Transaction,
  inTextOrder,
  RELATIVE_DATES,
  currentMonth,
  valueIfKnown,
} from '@budget/core';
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

const namesOf = (items: readonly Named[] = []) => items.map((item) => item.name);

const payeeNames = ({ payees }: SearchData) => namesOf(payees);

const payeeTags = ({ payees = [] }: SearchData) =>
  [...new Set(payees.flatMap((payee) => payee.tags ?? []))].toSorted(inTextOrder);

const yesOrNo = () => ['yes', 'no'];

const VALUES: Partial<Record<ValueField, (data: SearchData) => string[]>> = {
  payee: payeeNames,
  text: payeeNames,
  memo: ({ rows }) => rows.map((row) => row.memo).filter(Boolean),
  note: ({ rows }) => rows.map((row) => row.note).filter(Boolean),
  category: ({ categories }) => [
    'none',
    'Ready to Assign',
    'Transfer',
    'Split',
    ...namesOf(categories),
  ],
  account: ({ accounts }) => namesOf(accounts),
  transfer: ({ accounts = [] }) => namesOf(accounts.filter((account) => !account.closed)),
  schedule: ({ schedules }) => ['none', ...namesOf(schedules)],
  tag: ({ tags = [] }) => tags.map((tag) => tag.tag),
  'payee.tag': payeeTags,
  direction: () => ['in', 'out'],
  settled: yesOrNo,
  split: yesOrNo,
  date: () => [...RELATIVE_DATES],
  month: () => ['this month', 'last month', 'next month', currentMonth()],
};

export const searchValues = (field: ValueField, data: SearchData): string[] =>
  valueIfKnown(VALUES, field)?.(data) ?? [];
