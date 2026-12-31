import { type IsoDate, getLastDayOf, addMonths, getCurrentMonth, MAX_FORECAST_MONTHS, toIsoDate } from '@budget/core';
import { findChosenRange, type ReportRange } from './report-range.ts';

export const FORECAST_PRESETS = [
  { value: '1', label: 'To the end of next month' },
  { value: '3', label: 'Next 3 months' },
  { value: '6', label: 'Next 6 months' },
  { value: '12', label: 'Next 12 months' },
] as const;

export type ForecastPreset = (typeof FORECAST_PRESETS)[number]['value'];

export const DEFAULT_FORECAST: ForecastPreset = '12';

const endOf = (months: number, now: Date): IsoDate => getLastDayOf(addMonths(getCurrentMonth(now), months));

export const getLastForecastDay = (now = new Date()): IsoDate => endOf(MAX_FORECAST_MONTHS, now);

export function buildForecastRange(parameters: URLSearchParams, now = new Date()): ReportRange & { preset: ForecastPreset | null } {
  const today = toIsoDate(now);
  const chosen = findChosenRange(parameters.get('start'), parameters.get('end'));
  if (chosen && chosen.to >= today && chosen.to <= getLastForecastDay(now)) {
    return { from: chosen.from > today ? chosen.from : today, to: chosen.to, preset: null };
  }
  const preset = FORECAST_PRESETS.find((option) => option.value === parameters.get('months'))?.value ?? DEFAULT_FORECAST;
  return { from: today, to: endOf(Number(preset), now), preset };
}
