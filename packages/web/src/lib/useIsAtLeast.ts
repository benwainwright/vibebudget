import { valueFor } from '@budget/core';
import { useSyncExternalStore } from 'react';

const WIDTHS = { sm: 576, md: 768, lg: 992, xl: 1200, laptop: 1400, xxl: 1600 };

export function useIsAtLeast(size: keyof typeof WIDTHS): boolean {
  const query = `(min-width: ${String(valueFor(WIDTHS, size))}px)`;
  const follow = (onChange: () => void) => {
    const screen = matchMedia(query);
    screen.addEventListener('change', onChange);
    return () => {
      screen.removeEventListener('change', onChange);
    };
  };
  return useSyncExternalStore(follow, () => matchMedia(query).matches);
}
