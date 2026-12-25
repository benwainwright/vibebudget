import { type Account, type CategoryGroup, type Category, INCOME_CATEGORY_ID } from '@budget/core';

import { Flex } from 'antd';
import { SwitchField } from '../../../components/SwitchField/SwitchField.tsx';
import { SelectField } from '../../../components/SelectField/SelectField.tsx';
import { categoryOptions } from '../../../components/CategorySelect/category-options.tsx';
import { usePotSpending } from './usePotSpending.ts';

export interface PotSpendingProperties {
  readonly pot: Account;
  readonly groups: CategoryGroup[];
  readonly categories: Category[];
}

export function PotSpending({ pot, groups, categories }: PotSpendingProperties) {
  const { spentOn, setChoosing, save, isOn } = usePotSpending({ pot });
  return (
    <Flex vertical gap={12}>
      <SwitchField
        label="Money put in here is spent"
        description="For a pot you can’t take money out of yourself, such as Monzo’s investment round-ups."
        checked={isOn}
        onChange={(checked) => {
          setChoosing(checked);
          if (!checked && spentOn !== null) save.mutate(null);
        }}
      />
      {isOn && (
        <SelectField
          label="Spent on"
          placeholder="Choose a category"
          showSearch
          value={spentOn}
          options={categoryOptions({ groups, categories }).filter((group) => group.options[0]?.value !== INCOME_CATEGORY_ID)}
          onChange={(categoryId) => {
            save.mutate(categoryId);
          }}
          style={{ maxWidth: 320 }}
        />
      )}
    </Flex>
  );
}
