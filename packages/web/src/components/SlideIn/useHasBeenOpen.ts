import { useState } from 'react';

export function useHasBeenOpen(isOpen: boolean) {
  const [hasBeenOpen, setHasBeenOpen] = useState(isOpen);
  if (isOpen && !hasBeenOpen) {
    setHasBeenOpen(true);
  }
  return hasBeenOpen;
}
