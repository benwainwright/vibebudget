import { definedOnly, INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID, type Account, type Category, type CategoryGroup } from '@budget/core';
import { Select } from 'antd';
import { useId, useState } from 'react';
import { categoryName } from '../labels.ts';

interface Properties {
  label: string;
  value: string | null;
  groups: CategoryGroup[];
  categories: Category[];
  onChange: (categoryId: string | null) => void;
  hideLabel?: boolean;
  transferAccounts?: Account[];
}

const TRANSFER_PREFIX = `${TRANSFER_CATEGORY_ID}:`;

export function toChoice(categoryId: string | null, transferAccountId: string | null): string | null {
  return transferAccountId && categoryId === TRANSFER_CATEGORY_ID ? `${TRANSFER_PREFIX}${transferAccountId}` : categoryId;
}

export function fromChoice(choice: string | null): { categoryId: string | null; transferAccountId: string | null } {
  return choice?.startsWith(TRANSFER_PREFIX)
    ? { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: choice.slice(TRANSFER_PREFIX.length) }
    : { categoryId: choice, transferAccountId: null };
}

interface CategoryOptionsInput {
  groups: CategoryGroup[];
  categories: Category[];
  transferAccounts?: Account[] | undefined;
}

export function categoryOptions({ groups, categories, transferAccounts = [] }: CategoryOptionsInput) {
  return [
    { label: 'Income', title: 'Income', options: [{ value: INCOME_CATEGORY_ID, label: 'Ready to Assign' }] },
    ...(transferAccounts.length > 0
      ? [
          {
            label: 'Transfer to or from',
            title: 'Transfer to or from',
            options: transferAccounts.map((account) => ({ value: `${TRANSFER_PREFIX}${account.id}`, label: `Transfer: ${account.name}` })),
          },
        ]
      : []),
    ...groups
      .map((group) => ({
        label: group.name,
        title: group.name,
        options: categories
          .filter((category) => category.groupId === group.id)
          .map((category) => ({ value: category.id, label: category.name })),
      }))
      .filter((group) => group.options.length > 0),
  ];
}

const SPLIT_OPTION = '__split__';
const NONE_OPTION = '__none__';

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
  offerNone,
}: Properties & { opened?: boolean; onClose?: () => void; onSplit?: (() => void) | undefined; offerNone?: boolean }) {
  const options = [
    ...(offerNone && value !== null ? [{ label: 'None', title: 'None', options: [{ value: NONE_OPTION, label: 'Uncategorised' }] }] : []),
    ...categoryOptions({ groups, categories, transferAccounts }),
  ];
  const id = useId();
  const select = (
    <Select
      id={id}
      {...definedOnly({
        defaultOpen: opened,
        autoFocus: opened,
        'aria-label': hideLabel ? label : undefined,
        value: value ?? undefined,
        status: hideLabel && value === null ? 'error' : undefined,
      })}

      onOpenChange={(open) => !open && onClose?.()}

      placeholder="Uncategorised"
      options={
        onSplit
          ? [...options, { label: 'More', title: 'More', options: [{ value: SPLIT_OPTION, label: 'Split across categories…' }] }]
          : options
      }

      onChange={(next: string | undefined) => {
        next === SPLIT_OPTION ? onSplit?.() : onChange(next === undefined || next === NONE_OPTION ? null : next);
      }}
      showSearch={{ optionFilterProp: 'label' }}
      allowClear
      size={hideLabel ? 'small' : 'middle'}

      style={{ width: '100%', minWidth: 160 }}
      popupMatchSelectWidth={false}
    />
  );
  if (hideLabel) return select;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <label htmlFor={id} style={{ fontWeight: 500, fontSize: 14 }}>
        {label}
      </label>
      {select}
    </div>
  );
}

export function LazyCategorySelect({
  accounts,
  ...properties
}: Properties & {
  accounts: Account[] | undefined;
  onSplit?: () => void;
}) {
  const [active, setActive] = useState(false);
  if (active) {
    return (
      <CategorySelect
        {...properties}
        onSplit={
          properties.onSplit &&
          (() => {
            setActive(false);
            properties.onSplit?.();
          })
        }
        opened
        offerNone
        onClose={() => {
          setActive(false);
        }}
        onChange={(categoryId) => {
          setActive(false);
          properties.onChange(categoryId);
        }}
      />
    );
  }
  const name = properties.value === null ? '' : categoryName({ categoryId: properties.value, categories: properties.categories, accounts });
  return (
    <input
      aria-label={properties.label}
      placeholder="Uncategorised"
      value={name}
      readOnly
      className={properties.value === null ? 'cell-field cell-field-error' : 'cell-field'}
      onFocus={() => {
        setActive(true);
      }}
    />
  );
}
