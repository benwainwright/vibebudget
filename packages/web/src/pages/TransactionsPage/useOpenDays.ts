import { useState } from 'react';

export function useOpenDays() {
  const [openDays, setOpenDays] = useState<ReadonlySet<string>>(new Set());
  const toggleDay = (date: string) => {
    setOpenDays((current) => {
      const next = new Set(current);
      if (!next.delete(date)) {
        next.add(date);
      }
      return next;
    });
  };
  return { openDays, toggleDay };
}
