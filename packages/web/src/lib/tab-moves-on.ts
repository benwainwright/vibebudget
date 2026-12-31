import type { KeyboardEvent } from 'react';

export const moveOnWithTab = (event: KeyboardEvent) => {
  if (event.key === 'Tab') {
    event.stopPropagation();
  }
};
