import { hasText, required } from '@budget/core';
import { type KeyboardEvent, useContext } from 'react';
import { HandleContext, ListContext, type Place } from '#src/components/core/Sortable/contexts.ts';
import { announce } from '#src/notify/announce.ts';

const STEPS = new Map<string, -1 | 1>([
  ['ArrowUp', -1],
  ['ArrowDown', 1],
]);

const placeText = ({ position, of, within }: Place) =>
  [
    `is now ${String(position)} of ${String(of)}`,
    ...(hasText(within) ? [`in ${within}`] : []),
  ].join(' ');

const stuckText = (by: -1 | 1) => (by === 1 ? 'is already last' : 'is already first');

export function useDragHandle(name: string) {
  const { id, attributes, listeners, setActivatorNodeRef } = useContext(HandleContext);
  const { step } = required(useContext(ListContext));
  const onKeyDown = (event: KeyboardEvent) => {
    const by = STEPS.get(event.key);
    if (by === undefined) {
      return;
    }
    event.preventDefault();
    const place = step(required(id), by);
    announce(`${name} ${place ? placeText(place) : stuckText(by)}`);
  };
  return { attributes, listeners, setActivatorNodeRef, onKeyDown };
}
