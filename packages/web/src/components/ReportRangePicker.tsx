import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { Button, DatePicker, Flex, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useSearchParams } from 'react-router';
import { RANGE_PRESETS, rangeFromParams, stepRange, type RangePreset, type ReportRange } from '../reportRange.ts';

const CUSTOM = 'custom';

/** The days picked in the calendar, or those it had while either end is missing. */
export function pickedRange(dates: [Dayjs | null, Dayjs | null] | null, before: ReportRange): ReportRange {
  const [from, to] = dates ?? [];
  return from && to ? { from: from.format('YYYY-MM-DD'), to: to.format('YYYY-MM-DD') } : { from: before.from, to: before.to };
}

/** The range the page's address asks for, and a way to change it there. */
export function useReportRange() {
  const [params, setParams] = useSearchParams();
  const range = rangeFromParams(params);
  const change = (next: { preset: RangePreset } | ReportRange) => {
    const updated = new URLSearchParams(params);
    for (const key of ['range', 'from', 'to']) updated.delete(key);
    if ('preset' in next) updated.set('range', next.preset);
    else {
      updated.set('from', next.from);
      updated.set('to', next.to);
    }
    setParams(updated, { replace: true });
  };
  return { range, change };
}

/** Picks the days a report covers: a preset, any two days, or the same length before or after. */
export function ReportRangePicker({
  range,
  onChange,
}: {
  range: ReturnType<typeof rangeFromParams>;
  onChange: ReturnType<typeof useReportRange>['change'];
}) {
  return (
    <Flex gap={8} align="center" wrap>
      <Button icon={<LeftOutlined aria-hidden />} aria-label="Earlier" onClick={() => onChange(stepRange(range, -1))} />
      <Select
        aria-label="Dates shown"
        value={range.preset ?? CUSTOM}
        onChange={(value: RangePreset | typeof CUSTOM) => value !== CUSTOM && onChange({ preset: value })}
        options={[...RANGE_PRESETS, ...(range.preset ? [] : [{ value: CUSTOM, label: 'Your own dates' }])]}
        style={{ minWidth: 160 }}
      />
      <DatePicker.RangePicker
        aria-label="From and to"
        allowClear={false}
        format="D MMM YYYY"
        value={[dayjs(range.from), dayjs(range.to)]}
        onChange={(dates) => onChange(pickedRange(dates, range))}
      />
      <Button icon={<RightOutlined aria-hidden />} aria-label="Later" onClick={() => onChange(stepRange(range, 1))} />
    </Flex>
  );
}
