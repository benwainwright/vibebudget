import {
  addMonths,
  getLastDayOf,
  MAX_UPCOMING_MONTHS,
  getMonthOf,
  requirePresent,
  type IsoDate,
  upcomingQuerySchema,
  toIsoDate,
  compareText,
  addPeriod,
} from '@budget/core';

export interface UpcomingRange {
  from: IsoDate;
  to: IsoDate;
}

export const UPCOMING_PRESETS = [
  { value: 'week', label: 'Next week', period: 'weekly' },
  { value: 'month', label: 'Next month', period: 'monthly' },
  { value: '3-months', label: 'Next 3 months', period: 'every 3 months' },
  { value: '6-months', label: 'Next 6 months', period: 'every 6 months' },
  { value: 'year', label: 'Next 12 months', period: 'yearly' },
] as const;

export type UpcomingPreset = (typeof UPCOMING_PRESETS)[number]['value'];

export const getLastUpcomingDay = (today: IsoDate): IsoDate => getLastDayOf(addMonths(getMonthOf(today), MAX_UPCOMING_MONTHS - 1));

const DEFAULT_PRESET = UPCOMING_PRESETS[1];

export function buildUpcomingRange(parameters: URLSearchParams, now = new Date()): UpcomingRange & { preset: UpcomingPreset | null } {
  const today = toIsoDate(now);
  const own = { from: requirePresent([parameters.get('from') ?? '', today].toSorted(compareText).pop()), to: parameters.get('to') ?? '' };
  if (upcomingQuerySchema.safeParse(own).success) {
    return { ...own, preset: null };
  }
  const { value, period } = UPCOMING_PRESETS.find((option) => option.value === parameters.get('range')) ?? DEFAULT_PRESET;
  return { from: today, to: addPeriod(today, period), preset: value };
}
