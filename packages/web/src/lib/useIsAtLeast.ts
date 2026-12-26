import { valueFor } from '@budget/core';
import { useIsMedia } from './useIsMedia.ts';

const WIDTHS = { sm: 576, md: 768, lg: 992, xl: 1200, laptop: 1400, xxl: 1600 };

export const useIsAtLeast = (size: keyof typeof WIDTHS): boolean => useIsMedia(`(min-width: ${String(valueFor(WIDTHS, size))}px)`);
