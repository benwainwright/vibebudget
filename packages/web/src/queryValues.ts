import { RELATIVE_DATES, toIsoDate, type Account, type Transaction } from '@budget/core';
import type { ValueField } from './components/QueryInput.tsx';
import { useAccounts, useCategories, usePayees, useRecurring, useTags } from './queries.ts';

/** What a search, or a rule, can suggest for each field's value. */
export function searchValues(
  field: ValueField,
  data: {
    payees?: { name: string; tags?: string[] }[];
    categories?: { name: string }[];
    accounts?: Account[];
    tags?: { tag: string }[];
    schedules?: { name: string }[];
    rows: readonly Transaction[];
  },
): string[] {
  const categories = (data.categories ?? []).map((category) => category.name);
  const accounts = (data.accounts ?? []).map((account) => account.name);
  switch (field) {
    case 'payee':
    case 'text':
      return (data.payees ?? []).map((payee) => payee.name);
    case 'memo':
      return data.rows.map((row) => row.memo).filter(Boolean);
    case 'note':
      return data.rows.map((row) => row.note).filter(Boolean);
    case 'category':
      return ['none', 'Ready to Assign', 'Transfer', 'Split', ...categories];
    case 'account':
      return accounts;
    case 'transfer':
      return (data.accounts ?? []).filter((account) => !account.closed).map((account) => account.name);
    case 'schedule':
      return ['none', ...(data.schedules ?? []).map((schedule) => schedule.name)];
    case 'tag':
      return (data.tags ?? []).map((tag) => tag.tag);
    case 'payee.tag':
      return [...new Set((data.payees ?? []).flatMap((payee) => payee.tags ?? []))].sort();
    case 'direction':
      return ['in', 'out'];
    case 'settled':
    case 'split':
      return ['yes', 'no'];
    case 'date':
      return [...RELATIVE_DATES];
    case 'month':
      return ['this month', 'last month', 'next month', toIsoDate(new Date()).slice(0, 7)];
    default:
      return [];
  }
}

/** What the query editor suggests for each field's value, from your own data and the transactions shown. */
export function useQueryValues(rows: readonly Transaction[] = [], { rule = false } = {}): (field: ValueField) => string[] {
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
    // A rule sets a category of your own, or Ready to Assign.
    return rule && field === 'category' ? values.filter((value) => !['none', 'Transfer', 'Split'].includes(value)) : values;
  };
}
