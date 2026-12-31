import {
  addDays,
  addMonths,
  addMonthsToDate,
  getCurrentMonth,
  computeDaysBetween,
  type IsoDate,
  isIsoDate,
  getLastDayOf,
  getMonthOf,
  listMonths,
  getYearOf,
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

const buildMonths = (first: string, last: string): ReportRange => ({ from: `${first}-01`, to: getLastDayOf(last) });

export function buildPresetRange(preset: RangePreset, now = new Date()): ReportRange {
  const month = getCurrentMonth(now);
  const year = getYearOf(month);
  switch (preset) {
    case 'this-month': {
      return buildMonths(month, month);
    }
    case 'last-month': {
      return buildMonths(addMonths(month, -1), addMonths(month, -1));
    }
    case 'this-year': {
      return buildMonths(`${year}-01`, `${year}-12`);
    }
    case 'last-year': {
      return buildMonths(`${String(Number(year) - 1)}-01`, `${String(Number(year) - 1)}-12`);
    }
    case '3':
    case '6':
    case '12':
    case '24': {
      return buildMonths(addMonths(month, 1 - Number(preset)), month);
    }
  }
}

const isWholeMonths = ({ from, to }: ReportRange): boolean => from.endsWith('-01') && to === getLastDayOf(getMonthOf(to));

export function stepRange({ from, to }: ReportRange, direction: -1 | 1): ReportRange {
  if (isWholeMonths({ from, to })) {
    const count = listMonths(getMonthOf(from), getMonthOf(to)).length * direction;
    return buildMonths(addMonths(getMonthOf(from), count), addMonths(getMonthOf(to), count));
  }
  const days = (computeDaysBetween(from, to) + 1) * direction;
  return { from: addDays(from, days), to: addDays(to, days) };
}

export interface ComparedRanges {
  before: ReportRange;
  chosen: ReportRange;
}

function findSameDayBefore(today: IsoDate, range: ReportRange): IsoDate {
  const { from } = stepRange(range, -1);
  if (!isWholeMonths(range)) {
    return addDays(from, computeDaysBetween(range.from, today));
  }
  const month = getMonthOf(today);
  const back = -listMonths(getMonthOf(range.from), getMonthOf(range.to)).length;
  return today === getLastDayOf(month) ? getLastDayOf(addMonths(month, back)) : addMonthsToDate(today, back);
}

export function compareRanges({ from, to }: ReportRange, today: IsoDate): ComparedRanges {
  const before = stepRange({ from, to }, -1);
  if (today < from || today >= to) {
    return { before, chosen: { from, to } };
  }
  return { before: { from: before.from, to: findSameDayBefore(today, { from, to }) }, chosen: { from, to: today } };
}

interface StepLimits {
  readonly direction: -1 | 1;
  readonly first: IsoDate | undefined;
  readonly last: IsoDate | undefined;
}

export function stepWithin(range: ReportRange, { direction, first = '', last }: StepLimits): ReportRange | null {
  const { from, to } = stepRange(range, direction);
  if (to < first || (hasText(last) && from > last)) {
    return null;
  }
  return { from: from < first ? first : from, to: hasText(last) && to > last ? last : to };
}

export function findChosenRange(from: string | null, to: string | null): ReportRange | null {
  return hasText(from) && hasText(to) && isIsoDate(from) && isIsoDate(to) && from <= to ? { from, to } : null;
}

export function readRange(parameters: URLSearchParams, now = new Date()): ReportRange & { preset: RangePreset | null } {
  const chosen = findChosenRange(parameters.get('from'), parameters.get('to'));
  if (chosen) {
    const preset = RANGE_PRESETS.find((option) => {
      const range = buildPresetRange(option.value, now);
      return range.from === chosen.from && range.to === chosen.to;
    });
    return { ...chosen, preset: preset?.value ?? null };
  }
  const preset = RANGE_PRESETS.find((option) => option.value === parameters.get('range'))?.value ?? DEFAULT_PRESET;
  return { ...buildPresetRange(preset, now), preset };
}
