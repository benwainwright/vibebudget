import { useDeferredValue } from 'react';
import type { RowProperties } from './row-tools.ts';
import { useScreenWatch } from './useScreenWatch.ts';

export function useShownRow(latest: RowProperties) {
  const { isOnScreen, watch } = useScreenWatch();
  const later = useDeferredValue(latest);
  return { watch, shown: isOnScreen ? latest : later };
}
