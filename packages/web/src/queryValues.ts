import { toIsoDate, type Account, type QueryField, type Transaction } from '@budget/core';
import { useAccounts, useCategories, usePayees, useTags } from './queries.ts';

/** What a search can suggest for each field's value. */
export function searchValues(
  field: QueryField,
  data: {
    payees?: { name: string }[];
    categories?: { name: string }[];
    accounts?: Account[];
    tags?: { tag: string }[];
    rows: readonly Transaction[];
  },
): string[] {
  switch (field) {
    case 'payee':
    case 'text':
      return (data.payees ?? []).map((payee) => payee.name);
    case 'memo':
      return data.rows.map((row) => row.memo).filter(Boolean);
    case 'note':
      return data.rows.map((row) => row.note).filter(Boolean);
    case 'category':
      return ['none', 'Ready to Assign', 'Transfer', 'Split', ...(data.categories ?? []).map((category) => category.name)];
    case 'account':
      return (data.accounts ?? []).map((account) => account.name);
    case 'tag':
      return (data.tags ?? []).map((tag) => tag.tag);
    case 'direction':
      return ['in', 'out'];
    case 'date':
      return [toIsoDate(new Date())];
    default:
      return [];
  }
}

/** What the query editor suggests for each field's value, from your own data and the transactions shown. */
export function useQueryValues(rows: readonly Transaction[] = []): (field: QueryField) => string[] {
  const payees = usePayees();
  const categories = useCategories();
  const accounts = useAccounts();
  const tags = useTags();
  return (field) =>
    searchValues(field, { payees: payees.data, categories: categories.data?.categories, accounts: accounts.data, tags: tags.data, rows });
}
