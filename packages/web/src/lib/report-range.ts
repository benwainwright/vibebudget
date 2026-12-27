import {
  addDays,
  addMonths,
  currentMonth,
  daysBetween,
  type IsoDate,
  isIsoDate,
  lastDayOf,
  monthOf,
  monthRange,
  yearOf,
  hasText,
} from '@budget/core';

export interface ReportRange {
  from: IsoDate;
  to: IsoDate;
}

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

const months = (first: string, last: string): ReportRange => ({
  from: `${first}-01`,
  to: lastDayOf(last),
});

export function presetRange(preset: RangePreset, now = new Date()): ReportRange {
  const month = currentMonth(now);
  const year = yearOf(month);
  switch (preset) {
    case 'this-month': {
      return months(month, month);
    }
    case 'last-month': {
      return months(addMonths(month, -1), addMonths(month, -1));
    }
    case 'this-year': {
      return months(`${year}-01`, `${year}-12`);
    }
    case 'last-year': {
      return months(`${String(Number(year) - 1)}-01`, `${String(Number(year) - 1)}-12`);
    }
    case '3':
    case '6':
    case '12':
    case '24': {
      return months(addMonths(month, 1 - Number(preset)), month);
    }
  }
}

export function stepRange({ from, to }: ReportRange, direction: -1 | 1): ReportRange {
  if (from.endsWith('-01') && to === lastDayOf(monthOf(to))) {
    const count = monthRange(monthOf(from), monthOf(to)).length * direction;
    return months(addMonths(monthOf(from), count), addMonths(monthOf(to), count));
  }
  const days = (daysBetween(from, to) + 1) * direction;
  return { from: addDays(from, days), to: addDays(to, days) };
}

interface StepLimits {
  readonly direction: -1 | 1;
  readonly first: IsoDate | undefined;
  readonly last: IsoDate | undefined;
}

export function stepWithin(
  range: ReportRange,
  { direction, first = '', last }: StepLimits,
): ReportRange | null {
  const { from, to } = stepRange(range, direction);
  if (to < first || (hasText(last) && from > last)) {
    return null;
  }
  return { from: from < first ? first : from, to: hasText(last) && to > last ? last : to };
}

export function chosenRange(from: string | null, to: string | null): ReportRange | null {
  return hasText(from) && hasText(to) && isIsoDate(from) && isIsoDate(to) && from <= to
    ? { from, to }
    : null;
}

export function rangeFromParameters(
  parameters: URLSearchParams,
  now = new Date(),
): ReportRange & { preset: RangePreset | null } {
  const chosen = chosenRange(parameters.get('from'), parameters.get('to'));
  if (chosen) {
    const preset = RANGE_PRESETS.find((option) => {
      const range = presetRange(option.value, now);
      return range.from === chosen.from && range.to === chosen.to;
    });
    return { ...chosen, preset: preset?.value ?? null };
  }
  const preset =
    RANGE_PRESETS.find((option) => option.value === parameters.get('range'))?.value ??
    DEFAULT_PRESET;
  return { ...presetRange(preset, now), preset };
}
