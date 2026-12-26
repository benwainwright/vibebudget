import type { ReactNode } from 'react';

import { ExplainedDates } from '#src/components/ExplainedDates/ExplainedDates.tsx';
import { ReportRangePicker } from '#src/components/ReportRangePicker/ReportRangePicker.tsx';
import { useReportHeading } from './useReportHeading.ts';

interface ReportHeadingProperties {
  readonly children: ReactNode;
}

export function ReportHeading({ children }: ReportHeadingProperties) {
  const { range, change } = useReportHeading();
  return <ExplainedDates dates={<ReportRangePicker range={range} onChange={change} />}>{children}</ExplainedDates>;
}
