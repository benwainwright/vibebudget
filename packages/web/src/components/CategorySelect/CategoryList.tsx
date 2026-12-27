import { definedOnly, hasText } from '@budget/core';
import { Select } from 'antd';
import { OptionLine } from './OptionLine.tsx';
import type { ChoosingProperties } from './types.ts';
import { useCategoryList } from './useCategoryList.ts';

export interface CategoryListProperties extends ChoosingProperties {
  readonly id?: string;
  readonly label?: string;
  readonly error?: string | undefined;
  readonly onClose?: () => void;
}

const LOOK = {
  showSearch: { optionFilterProp: 'label' },
  style: { width: '100%', minWidth: 160 },
  popupMatchSelectWidth: false,
  placeholder: 'Choose category',
} as const;

export function CategoryList({ id, label, error, onClose, ...choosing }: CategoryListProperties) {
  const { options, onOpenChange, choose } = useCategoryList({ ...choosing, onClose });
  const isOpened = onClose !== undefined;
  return (
    <Select
      {...LOOK}
      {...definedOnly({ id, 'aria-label': label, value: choosing.value ?? undefined, status: hasText(error) ? 'error' : undefined })}
      defaultOpen={isOpened}
      autoFocus={isOpened}
      size={isOpened ? 'small' : 'middle'}
      allowClear={choosing.isRequired !== true}
      onOpenChange={onOpenChange}
      options={options}
      optionRender={({ data }) => 'value' in data && <OptionLine option={data} />}
      onChange={choose}
    />
  );
}
