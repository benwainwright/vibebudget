import { INCOME_CATEGORY_ID, SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID, type QueryNames } from '@budget/core';
import { useAccounts, useCategories, usePayees, useRecurring } from '../../queries/use-queries.ts';

const OWN_CATEGORIES = [
  [INCOME_CATEGORY_ID, 'Ready to Assign'],
  [TRANSFER_CATEGORY_ID, 'Transfer'],
  [SPLIT_CATEGORY_ID, 'Split'],
] as const;

export function useTransactionNames() {
  const { data: accounts } = useAccounts();
  const { data: { groups, categories } = { groups: [], categories: [] } } = useCategories();
  const { data: recurring } = useRecurring();
  const { data: payees } = usePayees();
  const names = {
    accounts: new Map(accounts?.map((account) => [account.id, account.name])),
    categories: new Map([...OWN_CATEGORIES, ...categories.map((category) => [category.id, category.name] as const)]),
    schedules: new Map(recurring?.map((series) => [series.id, series.name])),
    payeeTags: new Map(payees?.map((payee) => [payee.name, payee.tags])),
  } satisfies QueryNames;
  return { accounts, groups, categories, names };
}
