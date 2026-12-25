import { Flex } from 'antd';
import { SelectField } from '../../../components/SelectField/SelectField.tsx';
import { type UpcomingPreset, UPCOMING_PRESETS } from '../../../lib/upcoming-range.ts';
import { TypedDates } from '../TypedDates/TypedDates.tsx';
import type { useComingUpPage } from '../useComingUpPage.ts';

const CUSTOM = 'custom';

type DatesShownProperties = Readonly<Pick<ReturnType<typeof useComingUpPage>, 'range' | 'pickPreset' | 'shown' | 'pickDates'>>;

export function DatesShown({ range, pickPreset, shown, pickDates }: DatesShownProperties) {
  return (
    <Flex gap={12} wrap>
      <SelectField<UpcomingPreset | typeof CUSTOM>
        label="Show"
        value={range.preset ?? CUSTOM}
        onChange={(value) => value !== CUSTOM && pickPreset(value as UpcomingPreset)}
        options={[
          ...UPCOMING_PRESETS.map(({ value, label }) => ({ value, label })),
          ...(range.preset ? [] : [{ value: CUSTOM, label: 'Your own dates' } as const]),
        ]}
        style={{ flex: '1 1 200px', maxWidth: 400 }}
      />
      <TypedDates shown={shown} pickDates={pickDates} />
    </Flex>
  );
}
