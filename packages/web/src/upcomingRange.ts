import { addPeriod, toIsoDate, upcomingQuerySchema, type IsoDate } from '@budget/core';

/** The days to show payments for, both included. */
export interface UpcomingRange {
  from: IsoDate;
  to: IsoDate;
}

/** How far ahead of today to look. */
export const UPCOMING_PRESETS = [
  { value: 'week', label: 'Next week', period: 'weekly' },
  { value: 'month', label: 'Next month', period: 'monthly' },
  { value: '3-months', label: 'Next 3 months', period: 'every 3 months' },
  { value: '6-months', label: 'Next 6 months', period: 'every 6 months' },
  { value: 'year', label: 'Next 12 months', period: 'yearly' },
] as const;
export type UpcomingPreset = (typeof UPCOMING_PRESETS)[number]['value'];
const DEFAULT_PRESET = UPCOMING_PRESETS[1];

/** What's wrong with the days picked, or null when they can be shown. */
export function rangeProblem({ from, to }: UpcomingRange, today: IsoDate): string | null {
  if (from === '' || to === '') return 'Pick both dates';
  if (from < today) return 'Start from today or later';
  return upcomingQuerySchema.safeParse({ from, to }).error?.issues[0]?.message ?? null;
}

/**
 * The days a page's address asks for: its own, or a preset, or the next
 * month. A preset counts from today, so its address stays current.
 */
export function upcomingRange(params: URLSearchParams, now = new Date()): UpcomingRange & { preset: UpcomingPreset | null } {
  const today = toIsoDate(now);
  // An address kept from an earlier day starts from today by now.
  const own = { from: [params.get('from') ?? '', today].sort().pop() as IsoDate, to: params.get('to') ?? '' };
  if (rangeProblem(own, today) === null) return { ...own, preset: null };
  const { value, period } = UPCOMING_PRESETS.find((option) => option.value === params.get('range')) ?? DEFAULT_PRESET;
  return { from: today, to: addPeriod(today, period), preset: value };
}
