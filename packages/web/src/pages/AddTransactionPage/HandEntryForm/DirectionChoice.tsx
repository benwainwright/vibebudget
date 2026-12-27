import { Segmented } from 'antd';
import type { HandEntry } from './useHandEntryForm.ts';

type DirectionChoiceProperties = Readonly<Pick<HandEntry, 'direction' | 'setDirection'>>;

export function DirectionChoice({ direction, setDirection }: DirectionChoiceProperties) {
  return (
    <Segmented<'out' | 'in'>
      block
      aria-label="Paid out or in"
      value={direction}
      onChange={(value) => {
        setDirection(value);
      }}
      options={[
        { value: 'out', label: 'Paid out' },
        { value: 'in', label: 'Paid in' },
      ]}
    />
  );
}
