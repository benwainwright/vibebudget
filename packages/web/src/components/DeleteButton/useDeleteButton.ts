import { useState } from 'react';

export function useDeleteButton(isAsking: boolean) {
  const [isOpen, setIsOpen] = useState(isAsking);
  const [isUsed, setIsUsed] = useState(isAsking);
  const open = () => {
    setIsUsed(true);
    setIsOpen(true);
  };
  const close = () => {
    setIsOpen(false);
  };
  return { isOpen, setIsOpen, isUsed, open, close };
}
