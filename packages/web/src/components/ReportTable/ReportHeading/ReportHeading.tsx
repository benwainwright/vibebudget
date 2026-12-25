import type { ReactNode } from 'react';

import { Flex } from 'antd';
import { Muted } from '../../Muted/Muted.tsx';
import { ReportRangePicker } from '../../ReportRangePicker/ReportRangePicker.tsx';
import { useReportHeading } from './useReportHeading.ts';

interface ReportHeadingProperties {
  readonly children: ReactNode;
}

export function ReportHeading({ children }: ReportHeadingProperties) {
  const { range, change } = useReportHeading();
  return (
    <Flex justify="space-between" align="center" gap={12} wrap>
      <Muted>{children}</Muted>
      <ReportRangePicker range={range} onChange={change} />
    </Flex>
  );
}
