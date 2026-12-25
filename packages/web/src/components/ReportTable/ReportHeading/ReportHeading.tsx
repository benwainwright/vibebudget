import type { ReactNode } from 'react';
import { useReportRange } from '../../ReportRangePicker/useReportRange.ts';
import { Flex } from 'antd';
import { Muted } from '../../Muted/Muted.tsx';
import { ReportRangePicker } from '../../ReportRangePicker/ReportRangePicker.tsx';

export function ReportHeading({ children }: { children: ReactNode }) {
  const { range, change } = useReportRange();
  return (
    <Flex justify="space-between" align="center" gap={12} wrap>
      <Muted>{children}</Muted>
      <ReportRangePicker range={range} onChange={change} />
    </Flex>
  );
}
