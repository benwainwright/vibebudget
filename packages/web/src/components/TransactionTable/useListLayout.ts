import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import type { ListLayout } from './columns.ts';

export function useListLayout(): ListLayout {
  const isTable = useIsAtLeast('xl');
  const isTwoLine = useIsAtLeast('md');
  if (isTable) {
    return 'table';
  }
  return isTwoLine ? 'two-line' : 'phone';
}
