import { required, type IsoDate, upcomingQuerySchema, toIsoDate, inTextOrder, addPeriod } from '@budget/core';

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

const DEFAULT_PRESET = UPCOMING_PRESETS[1];

export function rangeProblem({ from, to }: UpcomingRange, today: IsoDate): string | null {
  if (from === '' || to === '') {
    return 'Pick both dates';
  }
  if (from < today) {
    return 'Start from today or later';
  }
  return upcomingQuerySchema.safeParse({ from, to }).error?.issues[0]?.message ?? null;
}

export function upcomingRange(parameters: URLSearchParams, now = new Date()): UpcomingRange & { preset: UpcomingPreset | null } {
  const today = toIsoDate(now);
  const own = { from: required([parameters.get('from') ?? '', today].toSorted(inTextOrder).pop()), to: parameters.get('to') ?? '' };
  if (rangeProblem(own, today) === null) {
    return { ...own, preset: null };
  }
  const { value, period } = UPCOMING_PRESETS.find((option) => option.value === parameters.get('range')) ?? DEFAULT_PRESET;
  return { from: today, to: addPeriod(today, period), preset: value };
}
