import { useReportRange } from '#src/components/features/reports/useReportRange.ts';

export function useReportHeading() {
  const { range, change } = useReportRange();
  return { range, change };
}
