import { useItem } from '#src/components/Sortable/useSortableItem.ts';
import { type SortableItemProperties } from './SortableItem.tsx';

export function useSortableItem({ id, disabled, style }: Pick<SortableItemProperties, 'id' | 'disabled' | 'style'>) {
  const { handle, ref, props } = useItem({ id, style, disabled });
  return { handle, ref, props };
}
