import type { KeyboardEvent } from 'react';

export const tabMovesOn = (event: KeyboardEvent) => {
  if (event.key === 'Tab') {
    event.stopPropagation();
  }
};
