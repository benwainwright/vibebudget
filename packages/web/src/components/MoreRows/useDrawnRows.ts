import { useState, startTransition } from 'react';

export const ROWS_AT_ONCE = 25;

export function useDrawnRows(restart: unknown = null) {
  const [drawn, setDrawn] = useState(ROWS_AT_ONCE);
  const [from, setFrom] = useState(restart);
  if (from !== restart) {
    setFrom(restart);
    setDrawn(ROWS_AT_ONCE);
  }
  const showMore = () => {
    startTransition(() => {
      setDrawn((count) => count + ROWS_AT_ONCE);
    });
  };
  return { drawn, showMore };
}
