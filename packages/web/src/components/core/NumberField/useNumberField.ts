import { useState } from 'react';

export function useNumberField() {
  const [typed, setTyped] = useState<number | null>(null);
  return { typed, setTyped };
}
