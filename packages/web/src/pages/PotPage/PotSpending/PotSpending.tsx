import { type Account, type CategoryGroup, type Category, INCOME_CATEGORY_ID } from '@budget/core';
import { useState } from 'react';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { updateList } from '../../../cache/lists.ts';
import { Flex } from 'antd';
import { SwitchField } from '../../../components/SwitchField/SwitchField.tsx';
import { SelectField } from '../../../components/SelectField/SelectField.tsx';
import { categoryOptions } from '../../../components/CategorySelect/category-options.tsx';

export function PotSpending({ pot, groups, categories }: { pot: Account; groups: CategoryGroup[]; categories: Category[] }) {
  const spentOn = pot.pot?.spentOn ?? null;
  const [choosing, setChoosing] = useState(false);
  const save = useOptimistic({
    mutationFn: (categoryId: string | null) =>
      unwrap(client.accounts[':id']['spent-on'].$put({ param: { id: pot.id }, json: { categoryId } })),
    scope: 'pot-spending',
    affects: [['accounts'], ['budget'], ['transactions'], ['dashboard'], ['pots']],
    update: (queryClient, categoryId) => {
      updateList<Account>({
        queryClient,
        queryKey: ['accounts'],
        change: (accounts) =>
          accounts.map((account) =>
            account.id === pot.id && account.pot
              ? { ...account, onBudget: categoryId === null, pot: { ...account.pot, spentOn: categoryId } }
              : account,
          ),
      });
    },
  });
  const isOn = choosing || spentOn !== null;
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
