import { Flex } from 'antd';
import { DateField } from '#src/components/DateField/DateField.tsx';
import type { useComingUpPage } from './useComingUpPage.ts';

type TypedDatesProperties = Readonly<Pick<ReturnType<typeof useComingUpPage>, 'shown' | 'pickDates'>>;

export function TypedDates({ shown, pickDates }: TypedDatesProperties) {
  return (
    <Flex gap={12} style={{ flex: '1 1 280px', maxWidth: 400 }}>
      <DateField
        label="From"
        canClear
        value={shown.from}
        onChange={(from) => {
          pickDates({ from });
        }}
        style={{ flex: 1, minWidth: 0 }}
      />
      <DateField
        label="To"
        canClear
        value={shown.to}
        onChange={(to) => {
          pickDates({ to });
        }}
        style={{ flex: 1, minWidth: 0 }}
      />
    </Flex>
  );
}
