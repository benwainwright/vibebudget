import { followChoice } from './category-choice.ts';
import { selectOptions } from './select-options.ts';
import type { ChoosingProperties } from './types.ts';
import { useCategoryChoices } from './useCategoryChoices.ts';

interface CategoryListInput extends ChoosingProperties {
  readonly onClose: (() => void) | undefined;
}

export function useCategoryList({ onClose, onChange, ...choosing }: CategoryListInput) {
  return {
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
