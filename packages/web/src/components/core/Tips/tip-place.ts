import type { CSSProperties } from 'react';

const GAP = 6;
const HALF_WIDTH = 140;
const ROOM_BELOW = 120;

export function tipPlace({ left, width, top, bottom }: DOMRect): CSSProperties {
  const centre = left + width / 2;
  const across = Math.max(HALF_WIDTH, Math.min(centre, innerWidth - HALF_WIDTH));
  return innerHeight - bottom < ROOM_BELOW
    ? { left: across, bottom: innerHeight - top + GAP }
    : { left: across, top: bottom + GAP };
}
