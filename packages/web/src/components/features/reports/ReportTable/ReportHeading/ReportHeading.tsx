import type { ReactNode } from 'react';

import { ExplainedDates } from '#src/components/core/ExplainedDates/ExplainedDates.tsx';
import { RANGE_PRESETS } from '#src/lib/report-range.ts';
import { RangePicker } from '#src/components/core/RangePicker/RangePicker.tsx';
import { useReportHeading } from './useReportHeading.ts';

interface ReportHeadingProperties {
  readonly children: ReactNode;
}

export function ReportHeading({ children }: ReportHeadingProperties) {
  const { range, change } = useReportHeading();
  return (
    <ExplainedDates dates={<RangePicker presets={RANGE_PRESETS} range={range} onChange={change} />}>
      {children}
    </ExplainedDates>
  );
}
