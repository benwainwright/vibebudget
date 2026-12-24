import { addMonths, currentMonth, isIsoDate, lastDayOf, MAX_FORECAST_MONTHS, toIsoDate, type IsoDate } from '@budget/core';
import type { ReportRange } from './reportRange.ts';

/** How far ahead to forecast, in whole months after this one. */
export const FORECAST_PRESETS = [
  { value: '1', label: 'To the end of next month' },
  { value: '3', label: 'Next 3 months' },
  { value: '6', label: 'Next 6 months' },
  { value: '12', label: 'Next 12 months' },
] as const;
export type ForecastPreset = (typeof FORECAST_PRESETS)[number]['value'];
export const DEFAULT_FORECAST: ForecastPreset = '12';

/** The last day of the month that many after this one. */
const endOf = (months: number, now: Date): IsoDate => lastDayOf(addMonths(currentMonth(now), months));

/** The furthest day a forecast reaches. */
export const lastForecastDay = (now = new Date()): IsoDate => endOf(MAX_FORECAST_MONTHS, now);

/**
 * The days a page's address asks to forecast: its own two dates, in `start`
 * and `end` (`from` and `to` are the other reports', which look back), or a
 * number of months. Dates that have gone by start from today.
 */
export function forecastRange(params: URLSearchParams, now = new Date()): ReportRange & { preset: ForecastPreset | null } {
  const today = toIsoDate(now);
  const start = params.get('start');
  const end = params.get('end');
  if (start && end && isIsoDate(start) && isIsoDate(end) && start <= end && end >= today && end <= lastForecastDay(now)) {
    return { from: start > today ? start : today, to: end, preset: null };
  }
  const preset = FORECAST_PRESETS.find((option) => option.value === params.get('months'))?.value ?? DEFAULT_FORECAST;
  return { from: today, to: endOf(Number(preset), now), preset };
}
