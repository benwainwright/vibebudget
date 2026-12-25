import type { Category, CategoryGroup } from '@budget/core';
import { sorted } from '../../../budget/arrange-budget.ts';
import { isUnsaved } from '../../../cache/temporary-id.ts';
import { Field } from '../../Field/Field.tsx';
import { Select } from 'antd';

export function MoveToSelect({
  value,
  onChange,
  exclude,
  groups,
  categories,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  exclude: (category: Category) => boolean;
  groups: CategoryGroup[];
  categories: Category[];
}) {
  const options = sorted(groups)
    .map((group) => ({
      label: group.name,
      title: group.name,
      options: sorted(categories)
        .filter((category) => category.groupId === group.id && !exclude(category) && !isUnsaved(category.id))
        .map((category) => ({ value: category.id, label: category.name })),
    }))
    .filter((group) => group.options.length > 0);
  return (
    <Field label="Move its transactions and money to">
      {(id) => (
        <Select
          id={id}
          placeholder="Nowhere: leave them uncategorised"
          size="small"
          options={options}
          value={value ?? undefined}
          onChange={(next: string | undefined) => {
            onChange(next ?? null);
          }}
          allowClear
          showSearch={{ optionFilterProp: 'label' }}
          getPopupContainer={(node) => node.parentElement as HTMLElement}
        />
      )}
    </Field>
  );
}
