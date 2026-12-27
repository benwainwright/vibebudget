import type { Transaction } from '@budget/core';
import type { ValueField } from './types.ts';
import {
  usePayees,
  useCategories,
  useAccounts,
  useTags,
  useRecurring,
} from '#src/queries/use-queries.ts';
import { searchValues } from './search-values.ts';

interface QueryValuesInput {
  rows?: readonly Transaction[];
  rule?: boolean;
}

export function useQueryValues({
  rows = [],
  rule = false,
}: QueryValuesInput): (field: ValueField) => string[] {
  const payees = usePayees();
  const categories = useCategories();
  const accounts = useAccounts();
  const tags = useTags();
  const schedules = useRecurring();
  return (field) => {
    const values = searchValues(field, {
      payees: payees.data,
      categories: categories.data?.categories,
      accounts: accounts.data,
      tags: tags.data,
      schedules: schedules.data,
      rows,
    });
    return rule && field === 'category'
      ? values.filter((value) => !['none', 'Transfer', 'Split'].includes(value))
      : values;
  };
}
