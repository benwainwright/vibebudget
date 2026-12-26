import { useSyncExternalStore } from 'react';

export function useIsMedia(query: string): boolean {
  const follow = (onChange: () => void) => {
    const screen = matchMedia(query);
    screen.addEventListener('change', onChange);
    return () => {
      screen.removeEventListener('change', onChange);
    };
  };
  return useSyncExternalStore(follow, () => matchMedia(query).matches);
}
