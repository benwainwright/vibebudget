import { useState } from 'react';
import { usePopUpOpener } from '#src/components/core/PopUp/usePopUpOpener.ts';

export function useButtonWithPopover() {
  const [isUsed, setIsUsed] = useState(false);
  const popUp = usePopUpOpener();
  return {
    ...popUp,
    isUsed,
    use: () => {
      setIsUsed(true);
      popUp.setIsOpen(true);
    },
  };
}
