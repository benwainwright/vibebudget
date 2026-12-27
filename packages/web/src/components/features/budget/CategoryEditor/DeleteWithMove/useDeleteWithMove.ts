import { useState } from 'react';

export function useDeleteWithMove() {
  const [moveTo, setMoveTo] = useState<string | null>(null);
  return { moveTo, setMoveTo };
}
