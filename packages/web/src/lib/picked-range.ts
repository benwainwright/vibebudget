import type { Dayjs } from 'dayjs';
import type { ReportRange } from './report-range.ts';

export function pickedRange(
  dates: [Dayjs | null, Dayjs | null] | null,
  before: ReportRange,
): ReportRange {
  const [from, to] = dates ?? [];
  return from && to
    ? { from: from.format('YYYY-MM-DD'), to: to.format('YYYY-MM-DD') }
    : { from: before.from, to: before.to };
}
