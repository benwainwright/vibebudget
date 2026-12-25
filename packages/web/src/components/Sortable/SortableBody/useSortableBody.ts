import { useItem } from '#src/components/Sortable/useSortableItem.ts';
import { type SortableBodyProperties } from './SortableBody.tsx';

export function useSortableBody({ id }: Pick<SortableBodyProperties, 'id'>) {
  const { handle, ref, props } = useItem({ id });
  return { handle, ref, props };
}
