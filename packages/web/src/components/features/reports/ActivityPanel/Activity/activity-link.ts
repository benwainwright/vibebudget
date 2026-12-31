import { hasText, quoteValue } from '@budget/core';
import { getClause, searchLink } from '#src/lib/search-link.ts';
import type { ActivityOf } from '#src/components/features/reports/ActivityPanel/ActivityPanel.tsx';

const UNCATEGORISED = 'category = none';

function describeCategoriesText(categories: ActivityOf['categories']): string {
  const named = categories.filter(({ id }) => hasText(id)).map(({ name }) => name);
  const known =
    named.length === 1 ? getClause('category', named.join('')) : `category in [${named.map((name) => quoteValue(name)).join(', ')}]`;
  const clauses = [...(named.length > 0 ? [known] : []), ...(named.length < categories.length ? [UNCATEGORISED] : [])];
  return clauses.length === 1 ? clauses.join('') : `(${clauses.join(' or ')})`;
}

export const getActivityLink = ({ from, to, categories }: Pick<ActivityOf, 'from' | 'to' | 'categories'>): string =>
  searchLink(`${describeCategoriesText(categories)} and date >= ${from} and date <= ${to}`);
