import {
  hasText,
  isPending,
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
import { categoryName } from '#src/lib/labels.ts';
import { queries } from '#src/queries/queries.ts';
import type { KeptNote } from './keep-for-later.ts';

type Choice = Pick<UpdateTransactionInput, 'categoryId' | 'transferAccountId'>;

interface Item {
  readonly payee: string;
  readonly date: string;
}

function knownCategories(queryClient: QueryClient) {
  const listed = queryClient.getQueryData(queries.categories().queryKey)?.categories;
  const budgets = queryClient.getQueriesData<BudgetMonth>({ queryKey: ['budget'] });
  return (
    listed ??
    budgets.flatMap(([, budget]) => budget?.groups.flatMap((group) => group.categories) ?? [])
  );
}

export const categoryNamed = (queryClient: QueryClient, categoryId: string | null) =>
  categoryName({ categoryId, categories: knownCategories(queryClient) });

export const itemNamed = ({ payee, date }: Item) => `${payee}, ${formatDate(date)}`;

function knownTransaction(queryClient: QueryClient, id: string): Transaction | undefined {
  const recent = queryClient.getQueryData<Dashboard>(['dashboard'])?.recent ?? [];
  return (
    findTransaction(queryClient, id) ??
    recent.flatMap((item) => (isPending(item) ? [] : [item])).find((item) => item.id === id)
  );
}

export function transactionNamed(queryClient: QueryClient, id: string): string {
  const transaction = knownTransaction(queryClient, id);
  return transaction ? itemNamed(transaction) : 'a transaction';
}

interface Categorised {
  readonly queryClient: QueryClient;
  readonly item: Item;
  readonly choice: Choice;
}

export function categorising({ queryClient, item, choice }: Categorised): string {
  return hasText(choice.transferAccountId)
    ? `Make ${itemNamed(item)} a transfer`
    : `Put ${itemNamed(item)} in ${categoryNamed(queryClient, choice.categoryId ?? null)}`;
}

interface Edit {
  readonly queryClient: QueryClient;
  readonly id: string;
  readonly changes: UpdateTransactionInput;
}

const isOnlyCategory = (changes: UpdateTransactionInput) =>
  Object.keys(changes).every((key) => key === 'categoryId' || key === 'transferAccountId');

export function editNote({ queryClient, id, changes }: Edit): KeptNote {
  const before = knownTransaction(queryClient, id);
  if (!before) {
    return { label: 'Change a transaction' };
  }
  return {
    label: isOnlyCategory(changes)
      ? categorising({ queryClient, item: before, choice: changes })
      : `Change ${itemNamed(before)}`,
    was: Object.fromEntries(Object.entries(before).filter(([key]) => Object.hasOwn(changes, key))),
  };
}

interface Line {
  readonly queryClient: QueryClient;
  readonly month: Month;
  readonly categoryId: string;
}

export function assignedNow({ queryClient, month, categoryId }: Line): Minor | undefined {
  const lines = queryClient
    .getQueryData<BudgetMonth>(['budget', month])
    ?.groups.flatMap((group) => group.categories);
  return lines?.find((line) => line.id === categoryId)?.assigned;
}
