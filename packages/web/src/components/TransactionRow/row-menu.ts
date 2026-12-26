import type { Transaction } from '@budget/core';
import type { MouseEvent } from 'react';
import type { RowContext } from './row-context.ts';

const KEEPS_THE_BROWSERS_MENU = 'a, .ant-select';

export function rowMenu(transaction: Transaction, { hasMouse, onMenu }: Pick<RowContext, 'hasMouse' | 'onMenu'>) {
  if (!hasMouse) {
    return {};
  }
  return {
    onContextMenu: (event: MouseEvent<HTMLElement>) => {
      const target = event.target;
      if (target instanceof Element && target.closest(KEEPS_THE_BROWSERS_MENU)) {
        return;
      }
      event.preventDefault();
      onMenu(transaction, { left: event.clientX, top: event.clientY });
    },
  };
}
