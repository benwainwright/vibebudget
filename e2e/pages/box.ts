import type { Locator } from '@playwright/test';
import { requirePresent } from '@budget/core';

export type Box = NonNullable<Awaited<ReturnType<Locator['boundingBox']>>>;

export async function boxOf(locator: Locator): Promise<Box> {
  return requirePresent(await locator.boundingBox());
}

export const middleOf = ({ x: left, y: top, width, height }: Box) => ({ left: left + width / 2, top: top + height / 2 });

const ACROSS = 'x';
const DOWN = 'y';

export const spot = (left: number, top: number) => ({ [ACROSS]: left, [DOWN]: top });
