import { pickDefined, hasText } from '@budget/core';
import { ChoiceList } from '#src/components/core/ChoiceList/ChoiceList.tsx';
import type { FieldControl } from '#src/components/core/field-control.ts';
import { OptionLine } from './OptionLine.tsx';
import type { ChoosingProperties } from './types.ts';
import { useCategoryList } from './useCategoryList.ts';

export interface CategoryListProperties extends ChoosingProperties {
  readonly control?: FieldControl;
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

export function CategoryList({ control, label, error, onClose, ...choosing }: CategoryListProperties) {
  const { list, isOpened, options, onOpenChange, choose } = useCategoryList({ ...choosing, onClose });
  return (
    <ChoiceList
      {...LOOK}
      ref={list}
      {...control}
      {...pickDefined({ 'aria-label': label, value: choosing.value ?? undefined, status: hasText(error) ? 'error' : undefined })}
      defaultOpen={isOpened}
      size={isOpened ? 'small' : 'middle'}
      allowClear={choosing.isRequired !== true}
      onOpenChange={onOpenChange}
      options={options}
      optionRender={({ data }) => 'value' in data && <OptionLine option={data} />}
      onChange={choose}
    />
  );
}
