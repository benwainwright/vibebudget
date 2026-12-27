import { type RecentTransaction, type Category, type Account, recentKey, SPLIT_CATEGORY_ID, isPending } from '@budget/core';
import { isSettling } from '#src/cache/settling.ts';
import { PanelLink } from '#src/components/PanelLink.tsx';
import { SlimPill } from '#src/components/SlimRow/SlimPill.tsx';
import { splitNames, categoryName } from '#src/lib/labels.ts';
import { SpokenOnly } from '#src/components/SpokenOnly/SpokenOnly.tsx';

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
    return <SlimPill title={isPending(item) ? undefined : splitNames({ splits: item.splits, categories, accounts })}>Split</SlimPill>;
  }
  const name = categoryName({ categoryId: item.categoryId, categories });
  return (
    <SlimPill color="blue" title={name}>
      {name}
    </SlimPill>
  );
}
