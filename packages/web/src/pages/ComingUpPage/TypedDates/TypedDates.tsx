import { Flex } from 'antd';
import { TextField } from '../../../components/TextField/TextField.tsx';
import type { useComingUpPage } from '../useComingUpPage.ts';

type TypedDatesProperties = Readonly<Pick<ReturnType<typeof useComingUpPage>, 'shown' | 'pickDates'>>;

export function TypedDates({ shown, pickDates }: TypedDatesProperties) {
  return (
    <Flex gap={12} style={{ flex: '1 1 280px', maxWidth: 400 }}>
      <TextField
        label="From"
        type="date"
        value={shown.from}
        onChange={(from) => {
          pickDates({ from });
        }}
        style={{ flex: 1, minWidth: 0 }}
      />
      <TextField
        label="To"
        type="date"
        value={shown.to}
        onChange={(to) => {
          pickDates({ to });
        }}
        style={{ flex: 1, minWidth: 0 }}
      />
    </Flex>
  );
}
