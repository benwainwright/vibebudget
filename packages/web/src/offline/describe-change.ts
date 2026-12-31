import {
  hasText,
  type BudgetMonth,
  type Dashboard,
  type Minor,
  type Month,
  type Transaction,
  type UpdateTransactionInput,
} from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { findTransaction } from '#src/cache/transaction-lists.ts';
import { formatDate } from '#src/lib/format.ts';
import { getCategoryName } from '#src/lib/labels.ts';
import { queries } from '#src/queries/queries.ts';
import type { KeptNote } from './keep-for-later.ts';

type Choice = Pick<UpdateTransactionInput, 'categoryId' | 'transferAccountId'>;

interface Item {
  readonly payee: string;
  readonly date: string;
}

function listKnownCategories(queryClient: QueryClient) {
  const listed = queryClient.getQueryData(queries.categories().queryKey)?.categories;
  const budgets = queryClient.getQueriesData<BudgetMonth>({ queryKey: ['budget'] });
  return listed ?? budgets.flatMap(([, budget]) => budget?.groups.flatMap((group) => group.categories) ?? []);
}

export const getCategoryNamed = (queryClient: QueryClient, categoryId: string | null) =>
  getCategoryName({ categoryId, categories: listKnownCategories(queryClient) });

export const getItemNamed = ({ payee, date }: Item) => `${payee}, ${formatDate(date)}`;

function findKnownTransaction(queryClient: QueryClient, id: string): Transaction | undefined {
  const recent = queryClient.getQueryData<Dashboard>(['dashboard'])?.recent ?? [];
  return findTransaction(queryClient, id) ?? recent.find((item) => item.id === id);
}

export function getTransactionNamed(queryClient: QueryClient, id: string): string {
  const transaction = findKnownTransaction(queryClient, id);
  return transaction ? getItemNamed(transaction) : 'a transaction';
}

interface Categorised {
  readonly queryClient: QueryClient;
  readonly item: Item;
  readonly choice: Choice;
}

export function getCategorising({ queryClient, item, choice }: Categorised): string {
  return hasText(choice.transferAccountId)
    ? `Make ${getItemNamed(item)} a transfer`
    : `Put ${getItemNamed(item)} in ${getCategoryNamed(queryClient, choice.categoryId ?? null)}`;
}

interface Edit {
  readonly queryClient: QueryClient;
  readonly id: string;
  readonly changes: UpdateTransactionInput;
}

const isOnlyCategory = (changes: UpdateTransactionInput) =>
  Object.keys(changes).every((key) => key === 'categoryId' || key === 'transferAccountId');

export function editNote({ queryClient, id, changes }: Edit): KeptNote {
  const before = findKnownTransaction(queryClient, id);
  if (!before) {
    return { label: 'Change a transaction' };
  }
  return {
    label: isOnlyCategory(changes) ? getCategorising({ queryClient, item: before, choice: changes }) : `Change ${getItemNamed(before)}`,
    was: Object.fromEntries(Object.entries(before).filter(([key]) => Object.hasOwn(changes, key))),
  };
}

interface Line {
  readonly queryClient: QueryClient;
  readonly month: Month;
  readonly categoryId: string;
}

export function findAssignedNow({ queryClient, month, categoryId }: Line): Minor | undefined {
  const lines = queryClient.getQueryData<BudgetMonth>(['budget', month])?.groups.flatMap((group) => group.categories);
  return lines?.find((line) => line.id === categoryId)?.assigned;
}
