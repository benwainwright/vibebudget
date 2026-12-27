import type { BudgetMonth, Dashboard, ToCategorise } from '@budget/core';
import { Flex } from 'antd';
import { NoMatches } from '#src/components/core/NoMatches.tsx';
import { FindCategory } from '#src/components/domain/categories/FindCategory.tsx';
import { CategoryOptions } from './CategoryOptions.tsx';
import { ItemDetails } from './ItemDetails.tsx';
import { OtherWays } from './OtherWays.tsx';
import { useCategoriseForm } from './useCategoriseForm.ts';

export interface CategoriseFormProperties {
  readonly dashboard: Dashboard;
  readonly budget: BudgetMonth;
  readonly list: readonly ToCategorise[];
  readonly item: ToCategorise;
  readonly onClose: () => void;
}

export function CategoriseForm(properties: CategoriseFormProperties) {
  const { find, setFind, accountName, options, choose, next, open } = useCategoriseForm(properties);
  const { list, item } = properties;
  return (
    <Flex vertical gap={16}>
      <ItemDetails
        item={item}
        position={list.indexOf(item) + 1}
        count={list.length}
        accountName={accountName}
      />
      <FindCategory found={options.length} value={find} onChange={setFind}>
        Choose the category it belongs in. Each says what it would have left
        {item.importId === null ? '' : ' once this settles'}, and whether its bills due before your
        next pay would still be paid.
      </FindCategory>
      {options.length === 0 ? (
        <NoMatches what="categories" search={find} />
      ) : (
        <CategoryOptions options={options} onChoose={choose} />
      )}
      <OtherWays item={item} next={next} onSkip={open} />
    </Flex>
  );
}
