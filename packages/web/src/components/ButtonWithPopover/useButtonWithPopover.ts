import { useState } from 'react';

const focusOn = (button: HTMLButtonElement | null) => {
  button?.focus();
};

export function useButtonWithPopover() {
  const [isUsed, setIsUsed] = useState(false);
  return {
    isUsed,
    use: () => {
      setIsUsed(true);
    },
    focusOn,
  };
}
