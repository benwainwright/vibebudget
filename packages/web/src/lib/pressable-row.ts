import { hasText } from '@budget/core';
import type { MouseEvent } from 'react';

const CONTROLS = 'a, button, input, label, .ant-select';

const TYPED_IN = 'input:not([type="checkbox"])';

const isTypedIn = (target: EventTarget) => target instanceof Element && target.closest(TYPED_IN) !== null;

export function buildPressableRow(onPress: (isRange: boolean) => void, except?: string) {
  return {
    'data-pressable': true,
    onMouseDown: (event: MouseEvent<HTMLElement>) => {
      if (event.shiftKey && !isTypedIn(event.target)) {
        event.preventDefault();
      }
    },
    onClick: (event: MouseEvent<HTMLElement>) => {
      const target = event.target;
      if (
        !(target instanceof Element) ||
        !event.currentTarget.contains(target) ||
        target.closest(hasText(except) ? `${CONTROLS}, ${except}` : CONTROLS) ||
        (!event.shiftKey && String(getSelection()) !== '')
      ) {
        return;
      }
      onPress(event.shiftKey);
    },
  };
}
