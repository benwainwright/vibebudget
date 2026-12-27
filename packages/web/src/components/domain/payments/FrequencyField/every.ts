import { isCustom, narrowed, type Frequency, type RepeatUnit } from '@budget/core';

export const every = (count: number, unit: RepeatUnit): Frequency =>
  narrowed(`every ${String(count)} ${unit}`, isCustom);
