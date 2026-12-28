import { useIsMedia } from './useIsMedia.ts';

export const useIsInstalledWithMouse = (): boolean =>
  useIsMedia('((display-mode: standalone) or (display-mode: window-controls-overlay)) and (hover: hover) and (pointer: fine)');
