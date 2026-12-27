import type { KeyboardEvent } from 'react';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import type { CategoryFieldProperties } from './CategoryField.tsx';

const isTyping = ({ key, ctrlKey, metaKey, altKey }: KeyboardEvent) =>
  key.length === 1 && key !== ' ' && !ctrlKey && !metaKey && !altKey;

export function useCategoryField({
  opensPanel,
  onOpen,
}: Required<Pick<CategoryFieldProperties, 'opensPanel' | 'onOpen'>>) {
  const isPhone = !useIsAtLeast('sm');
  const isPanel = isPhone || opensPanel;
  return {
    isPhone,
    isPanel,
    openByKey: (event: KeyboardEvent) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        onOpen();
      } else if (!isPanel && isTyping(event)) {
        onOpen();
      }
    },
  };
}
