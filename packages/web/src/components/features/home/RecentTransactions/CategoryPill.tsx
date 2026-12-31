import { SplitPill } from '#src/components/domain/transactions/SlimRow/SplitPill.tsx';
import { type Category, type Account, SPLIT_CATEGORY_ID, type Transaction } from '@budget/core';
import { PanelLink } from '#src/components/core/PanelLink.tsx';
import { SlimPill } from '#src/components/domain/transactions/SlimRow/SlimPill.tsx';
import { splitNames, getCategoryName } from '#src/lib/labels.ts';
import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';

interface CategoryPillProperties {
  readonly item: Transaction;
  readonly categories: Category[];
  readonly accounts: Account[] | undefined;
}

export function CategoryPill({ item, categories, accounts }: CategoryPillProperties) {
  if (item.categoryId === null) {
    return (
      <PanelLink to={`/categorise/${encodeURIComponent(item.id)}`}>
        <SlimPill color="orange">Choose category</SlimPill>
        <SpokenOnly> for {item.payee}</SpokenOnly>
      </PanelLink>
    );
  }
  if (item.categoryId === SPLIT_CATEGORY_ID) {
    return <SplitPill parts={splitNames({ splits: item.splits, categories, accounts })} />;
  }
  return <SlimPill color="blue">{getCategoryName({ categoryId: item.categoryId, categories })}</SlimPill>;
}
