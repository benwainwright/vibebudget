import type { CSSProperties } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { definedOnly } from '@budget/core';
import { CSS } from '@dnd-kit/utilities';

export function useItem({
  id,
  style,
  disabled,
}: {
  id: string;
  style?: CSSProperties | undefined;
  disabled?: boolean | undefined;
}) {
  const {
    attributes,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id,
    ...definedOnly({ disabled }),
  });
  return {
    handle: { id, attributes, listeners, setActivatorNodeRef },
    ref: setNodeRef,
    props: {
      style: { ...style, transform: CSS.Translate.toString(transform), transition },
      'data-dragging': String(isDragging),
    },
  };
}
