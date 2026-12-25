import { type IsoDate, lastDayOf, addMonths, currentMonth, MAX_FORECAST_MONTHS, toIsoDate, isIsoDate } from '@budget/core';
import type { ReportRange } from './report-range.ts';

export const FORECAST_PRESETS = [
  { value: '1', label: 'To the end of next month' },
  { value: '3', label: 'Next 3 months' },
  { value: '6', label: 'Next 6 months' },
  { value: '12', label: 'Next 12 months' },
] as const;

export type ForecastPreset = (typeof FORECAST_PRESETS)[number]['value'];

export const DEFAULT_FORECAST: ForecastPreset = '12';

const endOf = (months: number, now: Date): IsoDate => lastDayOf(addMonths(currentMonth(now), months));

export const lastForecastDay = (now = new Date()): IsoDate => endOf(MAX_FORECAST_MONTHS, now);

export function forecastRange(parameters: URLSearchParams, now = new Date()): ReportRange & { preset: ForecastPreset | null } {
  const today = toIsoDate(now);
  const start = parameters.get('start');
  const end = parameters.get('end');
  if (start && end && isIsoDate(start) && isIsoDate(end) && start <= end && end >= today && end <= lastForecastDay(now)) {
    return { from: start > today ? start : today, to: end, preset: null };
  }
  const preset = FORECAST_PRESETS.find((option) => option.value === parameters.get('months'))?.value ?? DEFAULT_FORECAST;
  return { from: today, to: endOf(Number(preset), now), preset };
}
