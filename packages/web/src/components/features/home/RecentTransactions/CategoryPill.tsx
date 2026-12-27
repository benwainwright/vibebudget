import { SplitPill } from '#src/components/domain/transactions/SlimRow/SplitPill.tsx';
import {
  type RecentTransaction,
  type Category,
  type Account,
  recentKey,
  SPLIT_CATEGORY_ID,
  isPending,
} from '@budget/core';
import { isSettling } from '#src/cache/settling.ts';
import { PanelLink } from '#src/components/core/PanelLink.tsx';
import { SlimPill } from '#src/components/domain/transactions/SlimRow/SlimPill.tsx';
import { splitNames, categoryName } from '#src/lib/labels.ts';
import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';

interface CategoryPillProperties {
  readonly item: RecentTransaction;
  readonly categories: Category[];
  readonly accounts: Account[] | undefined;
}

export function CategoryPill({ item, categories, accounts }: CategoryPillProperties) {
  if (item.categoryId === null) {
    const pill = <SlimPill color="orange">Choose category</SlimPill>;
    return isSettling(item) ? (
      pill
    ) : (
      <PanelLink to={`/categorise/${encodeURIComponent(recentKey(item))}`}>
        {pill}
        <SpokenOnly> for {item.payee}</SpokenOnly>
      </PanelLink>
    );
  }
  if (item.categoryId === SPLIT_CATEGORY_ID) {
    return isPending(item) ? (
      <SlimPill>Split</SlimPill>
    ) : (
      <SplitPill parts={splitNames({ splits: item.splits, categories, accounts })} />
    );
  }
  return (
    <SlimPill color="blue">{categoryName({ categoryId: item.categoryId, categories })}</SlimPill>
  );
}
