import { hasText, quoteValue } from '@budget/core';
import { clause, searchLink } from '#src/lib/search-link.ts';
import type { ActivityOf } from '#src/components/features/reports/ActivityPanel/ActivityPanel.tsx';

const UNCATEGORISED = 'category = none';

function categoriesText(categories: ActivityOf['categories']): string {
  const named = categories.filter(({ id }) => hasText(id)).map(({ name }) => name);
  const known =
    named.length === 1 ? clause('category', named.join('')) : `category in [${named.map((name) => quoteValue(name)).join(', ')}]`;
  const clauses = [...(named.length > 0 ? [known] : []), ...(named.length < categories.length ? [UNCATEGORISED] : [])];
  return clauses.length === 1 ? clauses.join('') : `(${clauses.join(' or ')})`;
}

export const activityLink = ({ from, to, categories }: Pick<ActivityOf, 'from' | 'to' | 'categories'>): string =>
  searchLink(`${categoriesText(categories)} and date >= ${from} and date <= ${to}`);
