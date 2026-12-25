import { clsx } from 'clsx';
import styles from './RecentTransactions.module.css';
import { type RecentTransaction, type Category, type Account, recentKey, SPLIT_CATEGORY_ID, isPending } from '@budget/core';
import { PanelLink } from '#src/components/PanelLink.tsx';
import { Tag } from 'antd';
import { splitNames, categoryName } from '#src/lib/labels.ts';

interface CategoryPillProperties {
  readonly item: RecentTransaction;
  readonly categories: Category[];
  readonly accounts: Account[] | undefined;
}

export function CategoryPill({ item, categories, accounts }: CategoryPillProperties) {
  if (item.categoryId === null) {
    return (
      <PanelLink to={`/categorise/${encodeURIComponent(recentKey(item))}`} aria-label={`Categorise ${item.payee}`}>
        <Tag color="orange" className={clsx(styles['recentPill'])}>
          Uncategorised
        </Tag>
      </PanelLink>
    );
  }
  if (item.categoryId === SPLIT_CATEGORY_ID) {
    return (
      <Tag
        className={clsx(styles['recentPill'])}
        title={isPending(item) ? undefined : splitNames({ splits: item.splits, categories, accounts })}
      >
        Split
      </Tag>
    );
  }
  const name = categoryName({ categoryId: item.categoryId, categories });
  return (
    <Tag color="blue" className={clsx(styles['recentPill'])} title={name}>
      {name}
    </Tag>
  );
}
