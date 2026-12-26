import { useIsMedia } from './useIsMedia.ts';

export const useHasMouse = (): boolean => useIsMedia('(min-width: 768px) and (hover: hover) and (pointer: fine)');
