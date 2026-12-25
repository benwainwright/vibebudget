import type { MouseEvent } from 'react';

const CONTROLS = 'a, button, input, label, .ant-select';

export function pressableRow(onPress: () => void, except?: string) {
  return {
    'data-pressable': true,
    onClick: (event: MouseEvent<HTMLElement>) => {
      const target = event.target as Element;
      if (
        !event.currentTarget.contains(target) ||
        target.closest(except ? `${CONTROLS}, ${except}` : CONTROLS) ||
        String(globalThis.getSelection()) !== ''
      )
        return;
      onPress();
    },
  };
}
