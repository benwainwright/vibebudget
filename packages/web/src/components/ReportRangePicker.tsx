import { definedOnly } from '@budget/core';
import type { IsoDate } from '@budget/core';
import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { Button, DatePicker, Flex, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useSearchParams } from 'react-router';
import { RANGE_PRESETS, rangeFromParameters, stepRange, type RangePreset, type ReportRange } from '../reportRange.ts';

const CUSTOM = 'custom';

export function pickedRange(dates: [Dayjs | null, Dayjs | null] | null, before: ReportRange): ReportRange {
  const [from, to] = dates ?? [];
  return from && to ? { from: from.format('YYYY-MM-DD'), to: to.format('YYYY-MM-DD') } : { from: before.from, to: before.to };
}

export function useReportRange() {
  const [parameters, setParameters] = useSearchParams();
  const range = rangeFromParameters(parameters);
  const change = (next: ReportRange | { preset: RangePreset }) => {
    const updated = new URLSearchParams(parameters);
    for (const key of ['range', 'from', 'to']) updated.delete(key);
    if ('preset' in next) updated.set('range', next.preset);
    else {
      updated.set('from', next.from);
      updated.set('to', next.to);
    }
    setParameters(updated, { replace: true });
  };
  return { range, change };
}

export function ReportRangePicker({
  range,
  onChange,
}: {
  range: ReturnType<typeof rangeFromParameters>;
  onChange: ReturnType<typeof useReportRange>['change'];
}) {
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

export function DatesFields<Preset extends string>({
  range,
  presets,
  onChange,
  first,
  last,
}: {
  range: ReportRange & { preset: Preset | null };
  presets: readonly { value: Preset; label: string }[];
  onChange: (next: ReportRange | { preset: Preset }) => void;
  first?: IsoDate;
  last?: IsoDate;
}) {
  return (
    <>
      <Select<Preset | typeof CUSTOM>
        aria-label="Dates shown"
        value={range.preset ?? CUSTOM}
        onChange={(value) => value !== CUSTOM && onChange({ preset: value })}
        options={[...presets, ...(range.preset ? [] : [{ value: CUSTOM, label: 'Your own dates' } as const])]}
        style={{ minWidth: 160 }}
      />
      <DatePicker.RangePicker
        aria-label="From and to"
        allowClear={false}
        format="D MMM YYYY"
        {...definedOnly({ minDate: first ? dayjs(first) : undefined, maxDate: last ? dayjs(last) : undefined })}

        value={[dayjs(range.from), dayjs(range.to)]}
        onChange={(dates) => {
          onChange(pickedRange(dates, range));
        }}
      />
    </>
  );
}
