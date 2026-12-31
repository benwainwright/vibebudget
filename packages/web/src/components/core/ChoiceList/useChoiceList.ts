import { useId } from 'react';

interface ChoiceListInput {
  readonly value: unknown;
  readonly describedBy: string | undefined;
}

const listValuesOf = (value: unknown): readonly unknown[] => {
  if (Array.isArray(value)) {
    return value;
  }
  return value === undefined ? [] : [value];
};

export function useChoiceList({ value, describedBy }: ChoiceListInput) {
  const id = useId();
  const values = listValuesOf(value);
  const getChosenId = (place: number) => `${id}-chosen-${String(place)}`;
  const ids = [...values.map((_value, place) => getChosenId(place)), describedBy].filter((each) => each !== undefined);
  return {
    describedBy: ids.length > 0 ? ids.join(' ') : undefined,
    getIdOf: (chosen: unknown) => getChosenId(values.indexOf(chosen)),
  };
}
