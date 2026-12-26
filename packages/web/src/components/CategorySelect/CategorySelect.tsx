import { definedOnly } from '@budget/core';
import { Select } from 'antd';
import { LabelledSelect } from './LabelledSelect.tsx';
import { useCategorySelect, type FullCategorySelectProperties } from './useCategorySelect.ts';

const LOOK = {
  showSearch: { optionFilterProp: 'label' },
  allowClear: true,
  style: { width: '100%', minWidth: 160 },
  popupMatchSelectWidth: false,
} as const;

export function CategorySelect({ hideLabel = true, ...properties }: FullCategorySelectProperties) {
  const { id, options, onOpenChange, choose } = useCategorySelect(properties);
  const { label, value, opened } = properties;
  const select = (
    <Select
      id={id}
      {...definedOnly({
        defaultOpen: opened,
        autoFocus: opened,
        'aria-label': hideLabel ? label : undefined,
        value: value ?? undefined,
        status: hideLabel && opened !== true && value === null ? 'error' : undefined,
      })}
      onOpenChange={onOpenChange}
      placeholder={opened === true ? 'Choose category' : 'Uncategorised'}
      options={options}
      onChange={choose}
      size={hideLabel ? 'small' : 'middle'}
      {...LOOK}
    />
  );
  if (hideLabel) {
    return select;
  }
  return (
    <LabelledSelect id={id} label={label}>
      {select}
    </LabelledSelect>
  );
}
