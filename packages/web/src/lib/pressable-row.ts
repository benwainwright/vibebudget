import { hasText } from '@budget/core';
import type { MouseEvent } from 'react';

const CONTROLS = 'a, button, input, label, .ant-select';

export function pressableRow(onPress: () => void, except?: string) {
  return {
    'data-pressable': true,
    onClick: (event: MouseEvent<HTMLElement>) => {
      const target = event.target;
      if (
        !(target instanceof Element) ||
        !event.currentTarget.contains(target) ||
        target.closest(hasText(except) ? `${CONTROLS}, ${except}` : CONTROLS) ||
        String(getSelection()) !== ''
      ) {
        return;
      }
      onPress();
    },
  };
}
