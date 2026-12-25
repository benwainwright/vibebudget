import { type CategoryGroup, type Category, type Account, definedOnly } from '@budget/core';
import { NONE_OPTION, categoryOptions, SPLIT_OPTION } from './category-options.tsx';
import { useId } from 'react';
import { Select } from 'antd';

export interface Properties {
  label: string;
  value: string | null;
  groups: CategoryGroup[];
  categories: Category[];
  onChange: (categoryId: string | null) => void;
  hideLabel?: boolean;
  transferAccounts?: Account[];
}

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
