import { useDeferredValue } from 'react';
import type { GroupRowsProperties } from './GroupRows.tsx';
import { useScreenWatch } from './useScreenWatch.ts';

export function useShownGroup(latest: GroupRowsProperties) {
  const { isOnScreen, watch } = useScreenWatch();
  const later = useDeferredValue(latest);
  return { watch, shown: isOnScreen ? latest : later };
}
