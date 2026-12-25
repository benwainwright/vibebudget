import { required } from '@budget/core';
import { useContext } from 'react';
import { HandleContext, ListContext } from '#src/components/Sortable/contexts.ts';

export function useDragHandle() {
  const { id, attributes, listeners, setActivatorNodeRef } = useContext(HandleContext);
  const { step } = required(useContext(ListContext));
  return { id, attributes, listeners, setActivatorNodeRef, step };
}
