import { INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID, type Account, type Category, type CategoryGroup } from '@budget/core';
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
  /**
   * Accounts a transfer can go to or come from. Given these, the picker
   * offers "Transfer: <account>" choices, whose values `fromChoice` reads.
   */
  transferAccounts?: Account[];
}

const TRANSFER_PREFIX = `${TRANSFER_CATEGORY_ID}:`;

/** The picker's value for a category, or for a transfer to or from an account. */
export function toChoice(categoryId: string | null, transferAccountId: string | null): string | null {
  return transferAccountId ? `${TRANSFER_PREFIX}${transferAccountId}` : categoryId;
}

/** What a picker's value means: a category, or a transfer and its other account. */
export function fromChoice(choice: string | null): { categoryId: string | null; transferAccountId: string | null } {
  return choice?.startsWith(TRANSFER_PREFIX)
    ? { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: choice.slice(TRANSFER_PREFIX.length) }
    : { categoryId: choice, transferAccountId: null };
}

export function categoryOptions(groups: CategoryGroup[], categories: Category[], transferAccounts?: Account[]) {
  return [
    {
      group: 'Income',
      items: [
        { value: INCOME_CATEGORY_ID, label: 'Ready to Assign' },
        ...(transferAccounts ? [] : [{ value: TRANSFER_CATEGORY_ID, label: 'Transfer between accounts' }]),
      ],
    },
    ...(transferAccounts && transferAccounts.length > 0
      ? [
          {
            group: 'Transfer to or from',
            items: transferAccounts.map((account) => ({ value: `${TRANSFER_PREFIX}${account.id}`, label: `Transfer: ${account.name}` })),
          },
        ]
      : []),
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
  transferAccounts,
}: Props & { opened?: boolean; onClose?: () => void; onSplit?: () => void }) {
  const options = categoryOptions(groups, categories, transferAccounts);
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
  const name = props.value === null ? '' : categoryName(props.value, props.categories, props.transferAccounts);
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
