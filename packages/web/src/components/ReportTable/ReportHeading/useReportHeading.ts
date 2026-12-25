import { useReportRange } from '../../ReportRangePicker/useReportRange.ts';

export function useReportHeading() {
  const { range, change } = useReportRange();
  return { range, change };
}
