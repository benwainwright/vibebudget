import { type RecentTransaction, type Category, type Account, recentKey, SPLIT_CATEGORY_ID, isPending } from '@budget/core';
import { PanelLink } from '../../PanelLink/PanelLink.tsx';
import { Tag } from 'antd';
import { splitNames, categoryName } from '../../../lib/labels.ts';

interface CategoryPillProperties {
  readonly item: RecentTransaction;
  readonly categories: Category[];
  readonly accounts: Account[] | undefined;
}

export function CategoryPill({ item, categories, accounts }: CategoryPillProperties) {
  if (item.categoryId === null) {
    return (
      <PanelLink to={`/categorise/${encodeURIComponent(recentKey(item))}`} aria-label={`Categorise ${item.payee}`}>
        <Tag color="orange" className="recent-pill">
          Uncategorised
        </Tag>
      </PanelLink>
    );
  }
  if (item.categoryId === SPLIT_CATEGORY_ID) {
    return (
      <Tag className="recent-pill" title={isPending(item) ? undefined : splitNames({ splits: item.splits, categories, accounts })}>
        Split
      </Tag>
    );
  }
  const name = categoryName({ categoryId: item.categoryId, categories });
  return (
    <Tag color="blue" className="recent-pill" title={name}>
      {name}
    </Tag>
  );
}
