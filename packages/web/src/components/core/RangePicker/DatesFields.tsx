import { useDatesFields } from './useDatesFields.ts';
import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import type { ReportRange } from '#src/lib/report-range.ts';
import { type IsoDate, definedOnly, hasText } from '@budget/core';
import { DatePicker } from 'antd';
import { ChoiceList } from '#src/components/core/ChoiceList/ChoiceList.tsx';
import { CUSTOM, presetPicker } from '#src/lib/custom-choice.ts';
import { pickedRange } from '#src/lib/picked-range.ts';
import dayjs from 'dayjs';

export interface DatesFieldsProperties<Preset extends string> {
  readonly range: ReportRange & { preset: Preset | null };
  readonly presets: readonly { readonly value: Preset; readonly label: string }[];
  readonly onChange: (next: ReportRange | { preset: Preset }) => void;
  readonly first?: IsoDate | undefined;
  readonly last?: IsoDate | undefined;
}

export function DatesFields<Preset extends string>({
  range,
  presets,
  onChange,
  first,
  last,
}: DatesFieldsProperties<Preset>) {
  const { from, to } = useDatesFields();
  return (
    <>
      <ChoiceList<Preset | typeof CUSTOM>
        aria-label="Dates shown"
        value={range.preset ?? CUSTOM}
        onChange={presetPicker<Preset>((preset) => {
          onChange({ preset });
        })}
        options={[
          ...presets,
          ...(hasText(range.preset) ? [] : [{ value: CUSTOM, label: 'Your own dates' } as const]),
        ]}
        style={{ minWidth: 160 }}
      />
      <SpokenOnly>
        <label htmlFor={from}>From</label>
        <label htmlFor={to}>To</label>
      </SpokenOnly>
      <DatePicker.RangePicker
        id={{ start: from, end: to }}
        allowClear={false}
        format="D MMM YYYY"
        {...definedOnly({
          minDate: hasText(first) ? dayjs(first) : undefined,
          maxDate: hasText(last) ? dayjs(last) : undefined,
        })}
        value={[dayjs(range.from), dayjs(range.to)]}
        onChange={(dates) => {
          onChange(pickedRange(dates, range));
        }}
      />
    </>
  );
}
