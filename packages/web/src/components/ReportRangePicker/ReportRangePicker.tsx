import type { Dayjs } from 'dayjs';
import { type ReportRange, rangeFromParameters, stepRange, RANGE_PRESETS } from '../../lib/report-range.ts';
import { useReportRange } from './useReportRange.ts';
import { Flex, Button } from 'antd';
import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { DatesFields } from '../DatesFields/DatesFields.tsx';

export const CUSTOM = 'custom';

export function pickedRange(dates: [Dayjs | null, Dayjs | null] | null, before: ReportRange): ReportRange {
  const [from, to] = dates ?? [];
  return from && to ? { from: from.format('YYYY-MM-DD'), to: to.format('YYYY-MM-DD') } : { from: before.from, to: before.to };
}

interface ReportRangePickerProperties {
  readonly range: ReturnType<typeof rangeFromParameters>;
  readonly onChange: ReturnType<typeof useReportRange>['change'];
}

export function ReportRangePicker({ range, onChange }: ReportRangePickerProperties) {
  return (
    <Flex gap={8} align="center" wrap>
      <Button
        icon={<LeftOutlined aria-hidden />}
        aria-label="Earlier"
        onClick={() => {
          onChange(stepRange(range, -1));
        }}
      />
      <DatesFields range={range} presets={RANGE_PRESETS} onChange={onChange} />
      <Button
        icon={<RightOutlined aria-hidden />}
        aria-label="Later"
        onClick={() => {
          onChange(stepRange(range, 1));
        }}
      />
    </Flex>
  );
}
