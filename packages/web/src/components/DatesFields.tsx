import type { ReportRange } from '#src/lib/report-range.ts';
import { type IsoDate, definedOnly } from '@budget/core';
import { Select, DatePicker } from 'antd';
import { CUSTOM, presetPicker } from '#src/lib/custom-choice.ts';
import { pickedRange } from './ReportRangePicker/ReportRangePicker.tsx';
import dayjs from 'dayjs';

interface DatesFieldsProperties<Preset extends string> {
  readonly range: ReportRange & { preset: Preset | null };
  readonly presets: readonly { readonly value: Preset; readonly label: string }[];
  readonly onChange: (next: ReportRange | { preset: Preset }) => void;
  readonly first?: IsoDate;
  readonly last?: IsoDate;
}

export function DatesFields<Preset extends string>({ range, presets, onChange, first, last }: DatesFieldsProperties<Preset>) {
  return (
    <>
      <Select<Preset | typeof CUSTOM>
        aria-label="Dates shown"
        value={range.preset ?? CUSTOM}
        onChange={presetPicker<Preset>((preset) => {
          onChange({ preset });
        })}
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
