import {
  INCOME_CATEGORY_ID,
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  type QueryNames,
} from '@budget/core';
import type { Repository } from '#src/repository/repository.ts';

interface Named {
  id: string;
  name: string;
}

const BUILT_IN_CATEGORIES: readonly Named[] = [
  { id: INCOME_CATEGORY_ID, name: 'Ready to Assign' },
  { id: TRANSFER_CATEGORY_ID, name: 'Transfer' },
  { id: SPLIT_CATEGORY_ID, name: 'Split' },
];

const namesById = (items: readonly Named[]) => new Map(items.map(({ id, name }) => [id, name]));

export async function readQueryNames(repository: Repository): Promise<QueryNames> {
  const [accounts, categories, schedules, payeeTags] = await Promise.all([
    repository.accounts.listAccounts(),
    repository.categories.listCategories(),
    repository.schedules.listRecurring(),
    repository.payees.payeeTagMap(),
  ]);
  return {
    payeeTags,
    accounts: namesById(accounts),
    schedules: namesById(schedules),
    categories: namesById([...BUILT_IN_CATEGORIES, ...categories]),
  };
}
