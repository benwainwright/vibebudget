import { useId } from 'react';

interface ChoiceListInput {
  readonly value: unknown;
  readonly describedBy: string | undefined;
}

const valuesOf = (value: unknown): readonly unknown[] => {
  if (Array.isArray(value)) {
    return value;
  }
  return value === undefined ? [] : [value];
};

export function useChoiceList({ value, describedBy }: ChoiceListInput) {
  const id = useId();
  const values = valuesOf(value);
  const chosenId = (place: number) => `${id}-chosen-${String(place)}`;
  const ids = [...values.map((_value, place) => chosenId(place)), describedBy].filter(
    (each) => each !== undefined,
  );
  return {
    describedBy: ids.length > 0 ? ids.join(' ') : undefined,
    idOf: (chosen: unknown) => chosenId(values.indexOf(chosen)),
  };
}
