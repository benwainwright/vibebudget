import { useReportRange } from '#src/components/RangePicker/useReportRange.ts';

export function useReportHeading() {
  const { range, change } = useReportRange();
  return { range, change };
}
