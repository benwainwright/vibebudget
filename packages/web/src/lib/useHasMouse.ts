import { useIsMedia } from './useIsMedia.ts';

export const useHasMouse = (): boolean =>
  useIsMedia('(min-width: 48em) and (hover: hover) and (pointer: fine)');
