import { useState } from 'react';
import type { ChoosingProperties } from '#src/components/domain/categories/CategorySelect/types.ts';
import { useCategoryChoices } from '#src/components/domain/categories/CategorySelect/useCategoryChoices.ts';

export function useCategoryPicker({ onChange, ...choosing }: ChoosingProperties) {
  const { value, onSplit } = choosing;
  const [isOpen, setIsOpen] = useState(false);
  const choices = useCategoryChoices(choosing);
  const close = () => {
    setIsOpen(false);
  };
  return {
    isOpen,
    close,
    open: () => {
      setIsOpen(true);
    },
    chosen: choices.find((choice) => choice.id === value),
    change: (categoryId: string | null) => {
      close();
      onChange(categoryId);
    },
    split:
      onSplit &&
      (() => {
        close();
        onSplit();
      }),
  };
}
