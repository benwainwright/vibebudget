import { isCustom, requireNarrowed, type Frequency, type RepeatUnit } from '@budget/core';

export const describeRepeat = (count: number, unit: RepeatUnit): Frequency => requireNarrowed(`every ${String(count)} ${unit}`, isCustom);
