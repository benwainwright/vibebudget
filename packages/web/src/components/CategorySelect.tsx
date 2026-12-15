import { INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID, type Category, type CategoryGroup } from '@budget/core';
import { Select, TextInput } from '@mantine/core';
import { useState } from 'react';
import { categoryName } from '../conditions.ts';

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

const SPLIT_OPTION = '__split__';

export function CategorySelect({
  label,
  value,
  groups,
  categories,
  onChange,
  hideLabel = true,
  opened,
  onClose,
  onSplit,
}: Props & { opened?: boolean; onClose?: () => void; onSplit?: () => void }) {
  const options = categoryOptions(groups, categories);
  return (
    <Select
      defaultDropdownOpened={opened}
      autoFocus={opened}
      onDropdownClose={onClose}
      aria-label={label}
      label={hideLabel ? undefined : label}
      placeholder="Uncategorised"
      data={onSplit ? [...options, { group: 'More', items: [{ value: SPLIT_OPTION, label: 'Split across categories…' }] }] : options}
      value={value}
      onChange={(next) => (next === SPLIT_OPTION ? onSplit?.() : onChange(next))}
      searchable
      clearable
      size="xs"
      error={hideLabel && value === null ? true : undefined}
      comboboxProps={{ withinPortal: true }}
    />
  );
}

/**
 * Looks like a category picker but is a plain field until you use it. A list
 * of transactions has one per row, and full pickers for hundreds of rows
 * make the page slow to draw.
 */
export function LazyCategorySelect(props: Props & { onSplit?: () => void }) {
  const [active, setActive] = useState(false);
  if (active) {
    return (
      <CategorySelect
        {...props}
        onSplit={
          props.onSplit &&
          (() => {
            setActive(false);
            props.onSplit?.();
          })
        }
        opened
        onClose={() => setActive(false)}
        onChange={(categoryId) => {
          setActive(false);
          props.onChange(categoryId);
        }}
      />
    );
  }
  const name = props.value === null ? '' : categoryName(props.value, props.categories);
  return (
    <TextInput
      aria-label={props.label}
      placeholder="Uncategorised"
      value={name}
      readOnly
      size="xs"
      error={props.value === null ? true : undefined}
      onFocus={() => setActive(true)}
      styles={{ input: { cursor: 'pointer' } }}
    />
  );
}
