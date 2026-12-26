import { useItem } from '#src/components/Sortable/useSortableItem.ts';
import { type SortableBodyProperties } from './SortableBody.tsx';

export function useSortableBody({ id, watch }: Pick<SortableBodyProperties, 'id' | 'watch'>) {
  const { handle, ref: setNode, props } = useItem({ id });
  return {
    handle,
    ref: (element: HTMLElement | null) => {
      setNode(element);
      watch?.(element);
    },
    props,
  };
}
