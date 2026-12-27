import type { RefSelectProps } from 'antd/es/select';
import { useLayoutEffect, useRef } from 'react';
import { followChoice } from './category-choice.ts';
import { selectOptions } from './select-options.ts';
import type { ChoosingProperties } from './types.ts';
import { useCategoryChoices } from './useCategoryChoices.ts';

interface CategoryListInput extends ChoosingProperties {
  readonly onClose: (() => void) | undefined;
}

export function useCategoryList({ onClose, onChange, ...choosing }: CategoryListInput) {
  const list = useRef<RefSelectProps>(null);
  const isOpened = onClose !== undefined;
  useLayoutEffect(() => {
    if (isOpened) {
      list.current?.focus({ preventScroll: true });
    }
  }, [isOpened]);
  return {
    list,
    isOpened,
    options: selectOptions(useCategoryChoices(choosing)),
    onOpenChange: (isOpen: boolean) => {
      if (!isOpen) {
        onClose?.();
      }
    },
    choose: (next: string | undefined) => {
      followChoice(next, { onChange, onSplit: choosing.onSplit });
    },
  };
}
