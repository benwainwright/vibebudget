import { Segmented } from 'antd';
import type { useHandEntryForm } from '../useHandEntryForm.ts';

type DirectionChoiceProperties = Readonly<Pick<ReturnType<typeof useHandEntryForm>, 'direction' | 'setDirection'>>;

export function DirectionChoice({ direction, setDirection }: DirectionChoiceProperties) {
  return (
    <Segmented
      block
      aria-label="Money in or out"
      value={direction}
      onChange={(value) => {
        setDirection(value as 'out' | 'in');
      }}
      options={[
        { value: 'out', label: 'Paid out' },
        { value: 'in', label: 'Paid in' },
      ]}
    />
  );
}
