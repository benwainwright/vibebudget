import { useIsRestoring } from '@tanstack/react-query';
import { useLayoutEffect } from 'react';

const removeOpeningFrame = () => document.querySelector('#opening-frame')?.remove();

export function useOnceRestored() {
  const isRestoring = useIsRestoring();
  useLayoutEffect(() => {
    if (!isRestoring) {
      removeOpeningFrame();
    }
  }, [isRestoring]);
  return { isRestoring };
}
