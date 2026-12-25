import { addMonths, currentMonth, isIsoDate, lastDayOf, monthOf, monthRange, toIsoDate, type IsoDate } from '@budget/core';

/** The days a report covers, both included. */
export interface ReportRange {
  from: IsoDate;
  to: IsoDate;
}

/** Ranges to pick from, each running to the end of a month so they step back whole months at a time. */
export const RANGE_PRESETS = [
  { value: 'this-month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: '3', label: 'Last 3 months' },
  { value: '6', label: 'Last 6 months' },
  { value: '12', label: 'Last 12 months' },
  { value: '24', label: 'Last 24 months' },
  { value: 'this-year', label: 'This year' },
  { value: 'last-year', label: 'Last year' },
] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number]['value'];
export const DEFAULT_PRESET: RangePreset = '12';

const months = (first: string, last: string): ReportRange => ({ from: `${first}-01`, to: lastDayOf(last) });

/** The days a preset covers now: those with a number are that many months, this one included. */
export function presetRange(preset: RangePreset, now = new Date()): ReportRange {
  const month = currentMonth(now);
  const year = month.slice(0, 4);
  switch (preset) {
    case 'this-month':
      return months(month, month);
    case 'last-month':
      return months(addMonths(month, -1), addMonths(month, -1));
    case 'this-year':
      return months(`${year}-01`, `${year}-12`);
    case 'last-year':
      return months(`${String(Number(year) - 1)}-01`, `${String(Number(year) - 1)}-12`);
    default:
      return months(addMonths(month, 1 - Number(preset)), month);
  }
}

const shiftDay = (date: IsoDate, days: number) => toIsoDate(new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000));

/**
 * The range as long as this one, just before it or just after. Whole months
 * step by whole months, so a month's length doesn't matter; other ranges
 * step by their number of days.
 */
export function stepRange({ from, to }: ReportRange, direction: -1 | 1): ReportRange {
  if (from.endsWith('-01') && to === lastDayOf(monthOf(to))) {
    const count = monthRange(monthOf(from), monthOf(to)).length * direction;
    return months(addMonths(monthOf(from), count), addMonths(monthOf(to), count));
  }
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
  return { from: shiftDay(from, days * direction), to: shiftDay(to, days * direction) };
}

/**
 * The range a page's address asks for: its own days, or a preset, or the
 * default preset. The preset it is, if it is one.
 */
export function rangeFromParams(params: URLSearchParams, now = new Date()): ReportRange & { preset: RangePreset | null } {
  const from = params.get('from');
  const to = params.get('to');
  if (from && to && isIsoDate(from) && isIsoDate(to) && from <= to) {
    const preset = RANGE_PRESETS.find((option) => {
      const range = presetRange(option.value, now);
      return range.from === from && range.to === to;
    });
    return { from, to, preset: preset?.value ?? null };
  }
  const preset = RANGE_PRESETS.find((option) => option.value === params.get('range'))?.value ?? DEFAULT_PRESET;
  return { ...presetRange(preset, now), preset };
}
