import type { Frequency, RepeatUnit } from '@budget/core';

export const every = (count: number, unit: RepeatUnit) => `every ${String(count)} ${unit}` as Frequency;
