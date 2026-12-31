import { findValueIfKnown, type Transaction } from '@budget/core';
import type { ValueField } from './types.ts';
import { usePayees, useCategories, useAccounts, useTags, useRecurring } from '#src/queries/use-queries.ts';
import { searchValues } from './search-values.ts';

const NOT_IN_RULES: Partial<Record<ValueField, readonly string[]>> = { category: ['none', 'Transfer', 'Split'], account: ['all'] };

interface QueryValuesInput {
  rows?: readonly Transaction[];
  rule?: boolean;
}

export function useQueryValues({ rows = [], rule = false }: QueryValuesInput): (field: ValueField) => string[] {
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
    return rule ? values.filter((value) => findValueIfKnown(NOT_IN_RULES, field)?.includes(value) !== true) : values;
  };
}
