import type { ReactNode } from 'react';

import { Flex } from 'antd';
import { HowThisWorks } from '#src/components/HowThisWorks/HowThisWorks.tsx';
import { ReportRangePicker } from '#src/components/ReportRangePicker/ReportRangePicker.tsx';
import { useReportHeading } from './useReportHeading.ts';

interface ReportHeadingProperties {
  readonly children: ReactNode;
}

export function ReportHeading({ children }: ReportHeadingProperties) {
  const { range, change } = useReportHeading();
  return (
    <Flex justify="space-between" align="center" gap={12} wrap>
      <HowThisWorks>{children}</HowThisWorks>
      <ReportRangePicker range={range} onChange={change} />
    </Flex>
  );
}
