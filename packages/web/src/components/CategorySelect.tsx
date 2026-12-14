import { INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID, type Category, type CategoryGroup } from '@budget/core';
import { Select } from '@mantine/core';

interface Props {
  label: string;
  value: string | null;
  groups: CategoryGroup[];
  categories: Category[];
  onChange: (categoryId: string | null) => void;
  hideLabel?: boolean;
}

export function categoryOptions(groups: CategoryGroup[], categories: Category[]) {
  return [
    {
      group: 'Income',
      items: [
        { value: INCOME_CATEGORY_ID, label: 'Ready to Assign' },
        { value: TRANSFER_CATEGORY_ID, label: 'Transfer between accounts' },
      ],
    },
    ...groups
      .map((group) => ({
        group: group.name,
        items: categories
          .filter((category) => category.groupId === group.id && !category.hidden)
          .map((category) => ({ value: category.id, label: category.name })),
      }))
      .filter((group) => group.items.length > 0),
  ];
}

export function CategorySelect({ label, value, groups, categories, onChange, hideLabel = true }: Props) {
  return (
    <Select
      aria-label={label}
      label={hideLabel ? undefined : label}
      placeholder="Uncategorised"
      data={categoryOptions(groups, categories)}
      value={value}
      onChange={onChange}
      searchable
      clearable
      size="xs"
      error={hideLabel && value === null ? true : undefined}
      comboboxProps={{ withinPortal: true }}
    />
  );
}
