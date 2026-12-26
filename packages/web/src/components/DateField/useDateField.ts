import type { Dayjs } from 'dayjs';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import type { DateFieldProperties } from './DateField.tsx';

export function useDateField({ onChange }: Pick<DateFieldProperties, 'onChange'>) {
  return {
    isPhone: !useIsAtLeast('sm'),
    pick: (picked: Dayjs | Dayjs[] | null) => {
      const [date] = [picked].flat();
      onChange(date?.format('YYYY-MM-DD') ?? '');
    },
  };
}
