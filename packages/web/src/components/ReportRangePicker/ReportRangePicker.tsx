import { type rangeFromParameters, stepRange, RANGE_PRESETS } from '#src/lib/report-range.ts';
import type { useReportRange } from './useReportRange.ts';
import { Flex, Button } from 'antd';
import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import styles from './ReportRangePicker.module.css';
import { DatesFields } from '#src/components/DatesFields.tsx';

interface ReportRangePickerProperties {
  readonly range: ReturnType<typeof rangeFromParameters>;
  readonly onChange: ReturnType<typeof useReportRange>['change'];
}

export function ReportRangePicker({ range, onChange }: ReportRangePickerProperties) {
  return (
    <Flex gap={8} align="center" wrap className={String(styles['rangePicker'])}>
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
