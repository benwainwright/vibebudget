import { definedOnly } from '@budget/core';
import { Select } from 'antd';
import { LabelledSelect } from './LabelledSelect/LabelledSelect.tsx';
import { useCategorySelect, type FullCategorySelectProperties } from './useCategorySelect.ts';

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
        status: hideLabel && value === null ? 'error' : undefined,
      })}
      onOpenChange={onOpenChange}
      placeholder="Uncategorised"
      options={options}
      onChange={choose}
      showSearch={{ optionFilterProp: 'label' }}
      allowClear
      size={hideLabel ? 'small' : 'middle'}
      style={{ width: '100%', minWidth: 160 }}
      popupMatchSelectWidth={false}
    />
  );
  return hideLabel ? (
    select
  ) : (
    <LabelledSelect id={id} label={label}>
      {select}
    </LabelledSelect>
  );
}
