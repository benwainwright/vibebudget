import { useReportRange } from '#src/components/ReportRangePicker/useReportRange.ts';

export function useReportHeading() {
  const { range, change } = useReportRange();
  return { range, change };
}
