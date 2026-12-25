import { Select } from 'antd';
import { categoryOptions } from '#src/components/CategorySelect/category-options.tsx';
import { Field } from '#src/components/Field.tsx';
import type { BulkProperties } from '#src/pages/TransactionsPage/BulkActions/types.ts';
import { KEEP, NONE } from './bulk-choices.ts';
import type { useBulkEditForm } from './useBulkEditForm.ts';

type BulkCategoryProperties = Readonly<
  Pick<ReturnType<typeof useBulkEditForm>, 'category' | 'setCategory'> & Pick<BulkProperties, 'context'>
>;

const KEEP_OPTIONS = {
  label: 'Keep',
  title: 'Keep',
  options: [
    { value: KEEP, label: 'Leave as it is' },
    { value: NONE, label: 'Uncategorised' },
  ],
};

export function BulkCategory({ category, setCategory, context }: BulkCategoryProperties) {
  const { groups, categories, accounts = [] } = context;
  const transferAccounts = accounts.filter((account) => !account.closed);
  return (
    <Field label="Category">
      {(id) => (
        <Select
          id={id}
          showSearch={{ optionFilterProp: 'label' }}
          value={category}
          onChange={setCategory}
          options={[KEEP_OPTIONS, ...categoryOptions({ groups, categories, transferAccounts })]}
        />
      )}
    </Field>
  );
}
