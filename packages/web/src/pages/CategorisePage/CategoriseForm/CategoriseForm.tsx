import type { BudgetMonth, Dashboard, ToCategorise } from '@budget/core';
import { Alert, Flex } from 'antd';
import { FindCategory } from '../../../components/FindCategory/FindCategory.tsx';
import { CategoryOptions } from './CategoryOptions/CategoryOptions.tsx';
import { ItemDetails } from './ItemDetails/ItemDetails.tsx';
import { OtherWays } from './OtherWays/OtherWays.tsx';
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
      <ItemDetails item={item} position={list.indexOf(item) + 1} count={list.length} accountName={accountName} />
      <FindCategory id="categorise-find" value={find} onChange={setFind}>
        Tap the category it belongs in. Each says what it would have left
        {item.importId === null ? '' : ' once this settles'}, and whether its bills due before your next pay would still be paid.
      </FindCategory>
      {options.length === 0 ? (
        <Alert type="info" title={`No category is called “${find.trim()}”.`} />
      ) : (
        <CategoryOptions options={options} onChoose={choose} />
      )}
      <OtherWays item={item} next={next} onSkip={open} />
    </Flex>
  );
}
