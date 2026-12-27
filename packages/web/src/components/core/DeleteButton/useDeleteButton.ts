import { useState } from 'react';
import { usePopUpOpener } from '#src/components/core/PopUp/usePopUpOpener.ts';

export function useDeleteButton(isAsking: boolean) {
  const popUp = usePopUpOpener(isAsking);
  const [isUsed, setIsUsed] = useState(isAsking);
  const open = () => {
    setIsUsed(true);
    popUp.setIsOpen(true);
  };
  const close = () => {
    popUp.setIsOpen(false);
  };
  return { ...popUp, isUsed, open, close };
}
