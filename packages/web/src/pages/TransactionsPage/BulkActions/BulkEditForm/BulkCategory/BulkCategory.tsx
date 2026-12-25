import { Field } from '../../../../../components/Field/Field.tsx';
import { Select } from 'antd';
import { categoryOptions } from '../../../../../components/CategorySelect/category-options.tsx';
import { KEEP, NONE, type BulkEditFormProperties } from '../BulkEditForm.tsx';
import type { useBulkEditForm } from '../useBulkEditForm.ts';

type BulkCategoryProperties = Readonly<
  Pick<ReturnType<typeof useBulkEditForm>, 'category' | 'setCategory'> & Pick<BulkEditFormProperties, 'groups' | 'categories' | 'accounts'>
>;

export function BulkCategory({ category, setCategory, groups, categories, accounts }: BulkCategoryProperties) {
  return (
    <Field label="Category">
      {(id) => (
        <Select
          id={id}
          showSearch={{ optionFilterProp: 'label' }}
          value={category}
          onChange={setCategory}
          options={[
            {
              label: 'Keep',
              title: 'Keep',
              options: [
                { value: KEEP, label: 'Leave as it is' },
                { value: NONE, label: 'Uncategorised' },
              ],
            },
            ...categoryOptions({ groups, categories, transferAccounts: accounts.filter((account) => !account.closed) }),
          ]}
        />
      )}
    </Field>
  );
}
