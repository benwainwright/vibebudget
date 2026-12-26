import { useState } from 'react';

export interface Picking {
  readonly isOn: boolean;
  readonly isRange?: boolean;
}

interface RangePickInput {
  readonly ids: readonly string[];
  readonly pick: (ids: readonly string[], isOn: boolean) => void;
}

export function useRangePick({ ids, pick }: RangePickInput) {
  const [last, setLast] = useState<string | null>(null);
  return (id: string, { isOn, isRange = false }: Picking) => {
    const start = isRange && last !== null ? ids.indexOf(last) : -1;
    const end = ids.indexOf(id);
    pick(start === -1 ? [id] : ids.slice(Math.min(start, end), Math.max(start, end) + 1), isOn);
    setLast(id);
  };
}
