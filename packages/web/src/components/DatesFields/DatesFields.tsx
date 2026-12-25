import type { ReportRange } from '../../lib/report-range.ts';
import { type IsoDate, definedOnly } from '@budget/core';
import { Select, DatePicker } from 'antd';
import { CUSTOM, pickedRange } from '../ReportRangePicker/ReportRangePicker.tsx';
import dayjs from 'dayjs';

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
